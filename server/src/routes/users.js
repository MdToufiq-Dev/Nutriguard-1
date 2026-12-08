import express from 'express';
import config from '../config/env.js';
import pool from '../db/pool.js';
import { UserConstraintsModel } from '../db/models/userConstraints.js';

const router = express.Router();

// Get current user info
router.get('/me', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT id, email, name, country, age, phone, is_verified, role FROM users WHERE id = $1', [req.user.id]);
    if (!result.rows[0]) {
      return res.status(404).json({ error: { message: 'User not found' } });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
});

// Update current user info
router.put('/me', async (req, res, next) => {
  try {
    const { name, country, age, phone } = req.body || {};
    const result = await pool.query(
      `UPDATE users SET name = COALESCE($1, name), country = COALESCE($2, country), age = COALESCE($3, age), phone = COALESCE($4, phone)
       WHERE id = $5 RETURNING id, email, name, country, age, phone, is_verified, role`,
      [name, country, age ? Number(age) : null, phone, req.user.id]
    );
    return res.json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
});

const canAccessUser = (req, userId) => (
  config.authMode === 'dev' || userId === req.user.id
);

const getConstraints = async (req, res, next, userId) => {
  if (!canAccessUser(req, userId)) {
    return res.status(403).json({ error: { message: 'You cannot access another user\'s constraints' } });
  }

  try {
    const constraints = await UserConstraintsModel.getByUserId(userId);
    if (!constraints) {
      return res.status(404).json({ error: { message: 'Constraints not found' } });
    }
    return res.json(constraints);
  } catch (error) {
    return next(error);
  }
};

const updateConstraints = async (req, res, next, userId) => {
  if (!canAccessUser(req, userId)) {
    return res.status(403).json({ error: { message: 'You cannot modify another user\'s constraints' } });
  }

  try {
    const constraints = await UserConstraintsModel.upsert(userId, req.body);
    return res.json(constraints);
  } catch (error) {
    return next(error);
  }
};

// Authenticated user's preferred endpoints.
router.get('/me/constraints', (req, res, next) => getConstraints(req, res, next, req.user.id));
router.put('/me/constraints', (req, res, next) => updateConstraints(req, res, next, req.user.id));

// Legacy endpoints are retained for development compatibility. In JWT mode they
// can only address the user represented by the verified token.
router.get('/:userId/constraints', (req, res, next) => getConstraints(req, res, next, req.params.userId));
router.put('/:userId/constraints', (req, res, next) => updateConstraints(req, res, next, req.params.userId));

export default router;
