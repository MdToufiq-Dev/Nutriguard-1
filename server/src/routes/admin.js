import express from 'express';
import pool from '../db/pool.js';
import { UserConstraintsModel } from '../db/models/userConstraints.js';
import { auth, requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const adminUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  country: user.country,
  age: user.age,
  phone: user.phone,
  isVerified: user.is_verified,
  role: user.role || 'user',
  createdAt: user.created_at,
  medicalProfile: user.medical_profile || null,
  preferences: user.preferences || null,
});

const hasTable = async (client, tableName) => {
  const result = await client.query(
    'SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2) AS exists',
    ['public', tableName]
  );
  return result.rows[0].exists;
};

const userDetailsQuery = `
  SELECT
    u.id, u.email, u.name, u.country, u.age, u.phone,
    u.is_verified, u.role, u.created_at,
    row_to_json(mp) AS medical_profile,
    row_to_json(uc) AS preferences
  FROM users u
  LEFT JOIN medical_profiles mp ON mp.user_id = u.id
  LEFT JOIN user_constraints uc ON uc.user_id = u.id
`;

router.use(auth, requireAdmin);

router.get('/users', async (req, res, next) => {
  try {
    const result = await pool.query(`${userDetailsQuery} ORDER BY u.created_at DESC`);
    return res.json({ users: result.rows.map(adminUser) });
  } catch (error) {
    return next(error);
  }
});

router.get('/users/:userId', async (req, res, next) => {
  try {
    const result = await pool.query(`${userDetailsQuery} WHERE u.id = $1`, [req.params.userId]);
    if (!result.rows[0]) {
      return res.status(404).json({
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND',
          status: 404,
        },
      });
    }
    return res.json({ user: adminUser(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

router.put('/users/:userId/preferences', async (req, res, next) => {
  const { goal, diet_type, daily_budget, calorie_target, meal_timings } = req.body || {};
  if (!goal || !diet_type || daily_budget === undefined || !calorie_target || !meal_timings) {
    return res.status(400).json({
      error: {
        message: 'goal, diet_type, daily_budget, calorie_target, and meal_timings are required',
        code: 'VALIDATION_ERROR',
        status: 400,
      },
    });
  }

  try {
    const user = await pool.query('SELECT id FROM users WHERE id = $1', [req.params.userId]);
    if (!user.rows[0]) {
      return res.status(404).json({ error: { message: 'User not found', code: 'USER_NOT_FOUND', status: 404 } });
    }
    const preferences = await UserConstraintsModel.upsert(req.params.userId, {
      goal,
      diet_type,
      daily_budget: Number(daily_budget),
      calorie_target: Number(calorie_target),
      meal_timings,
    });
    return res.json({ preferences });
  } catch (error) {
    return next(error);
  }
});

router.delete('/users/:userId', async (req, res, next) => {
  if (req.params.userId === req.user.id) {
    return res.status(400).json({
      error: {
        message: 'You cannot delete your own administrator account',
        code: 'SELF_DELETE_NOT_ALLOWED',
        status: 400,
      },
    });
  }

  const client = await pool.connect();
  let committed = false;
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT id, email FROM users WHERE id = $1', [req.params.userId]);
    if (!existing.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND',
          status: 404,
        },
      });
    }

    // Remove dependent records explicitly because legacy foreign keys do not all
    // use ON DELETE CASCADE.
    await client.query(
      'DELETE FROM plan_meals WHERE plan_id IN (SELECT id FROM plans WHERE user_id = $1)',
      [req.params.userId]
    );
    await client.query('DELETE FROM plans WHERE user_id = $1', [req.params.userId]);
    await client.query('DELETE FROM user_constraints WHERE user_id = $1', [req.params.userId]);
    await client.query('DELETE FROM compliance WHERE user_id = $1', [req.params.userId]);
    await client.query('DELETE FROM scan_history WHERE user_id = $1', [req.params.userId]);
    if (await hasTable(client, 'favorite_restaurants')) {
      await client.query('DELETE FROM favorite_restaurants WHERE user_id = $1', [req.params.userId]);
    }
    if (await hasTable(client, 'delivery_orders')) {
      await client.query('DELETE FROM delivery_orders WHERE user_id = $1', [req.params.userId]);
    }
    await client.query('DELETE FROM medical_profiles WHERE user_id = $1', [req.params.userId]);
    await client.query('DELETE FROM otps WHERE email = $1', [existing.rows[0].email]);
    await client.query('DELETE FROM users WHERE id = $1', [req.params.userId]);
    await client.query('COMMIT');
    committed = true;

    return res.json({ message: 'User deleted successfully', user: existing.rows[0] });
  } catch (error) {
    if (!committed) {
      await client.query('ROLLBACK').catch(() => {});
    }
    return next(error);
  } finally {
    client.release();
  }
});

export default router;
