import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import pool from '../db/pool.js';
import { hashPassword } from '../services/passwordService.js';
import { getToken } from '../services/authToken.js';
import config from '../config/env.js';

if (config.authMode !== 'jwt') {
  throw new Error('Admin tests require AUTH_MODE=jwt');
}

const admin = {
  id: 'admin-test-user',
  email: 'admin-test@example.com',
  name: 'Test Admin',
  role: 'admin',
  is_verified: true,
};

const regularUser = {
  id: 'regular-test-user',
  email: 'regular-test@example.com',
  name: 'Regular User',
  role: 'user',
  is_verified: true,
};

const adminToken = () => getToken(admin);
const userToken = () => getToken(regularUser);

async function resetUsers() {
  const ids = [admin.id, regularUser.id];
  await pool.query('DELETE FROM plan_meals WHERE plan_id IN (SELECT id FROM plans WHERE user_id = ANY($1::text[]))', [ids]);
  await pool.query('DELETE FROM plans WHERE user_id = ANY($1::text[])', [ids]);
  await pool.query('DELETE FROM user_constraints WHERE user_id = ANY($1::text[])', [ids]);
  await pool.query('DELETE FROM compliance WHERE user_id = ANY($1::text[])', [ids]);
  await pool.query('DELETE FROM scan_history WHERE user_id = ANY($1::text[])', [ids]);
  await pool.query('DELETE FROM medical_profiles WHERE user_id = ANY($1::text[])', [ids]);
  await pool.query('DELETE FROM otps WHERE email IN ($1, $2)', [admin.email, regularUser.email]);
  await pool.query('DELETE FROM users WHERE id = ANY($1::text[])', [ids]);
}

describe('Admin API', () => {
  beforeEach(async () => {
    await resetUsers();
    const passwordHash = await hashPassword('admin-password');
    await pool.query(
      `INSERT INTO users (id, email, name, password_hash, is_verified, role)
       VALUES ($1, $2, $3, $4, TRUE, 'admin'), ($5, $6, $7, $4, TRUE, 'user')`,
      [admin.id, admin.email, admin.name, passwordHash, regularUser.id, regularUser.email, regularUser.name]
    );
  });

  it('allows an administrator to log in and list users with profile data', async () => {
    const login = await request(app).post('/api/auth/admin-login').send({
      email: admin.email,
      password: 'admin-password',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('admin');

    const listing = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(listing.status).toBe(200);
    expect(listing.body.users).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: admin.id, role: 'admin' }),
      expect.objectContaining({ id: regularUser.id, role: 'user' }),
    ]));
    expect(listing.body.users.find((user) => user.id === regularUser.id)).toMatchObject({
      email: regularUser.email,
      role: 'user',
    });
  });

  it('rejects invalid admin credentials and regular users', async () => {
    const invalid = await request(app).post('/api/auth/admin-login').send({
      email: regularUser.email,
      password: 'admin-password',
    });
    expect(invalid.status).toBe(401);

    const forbidden = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${userToken()}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('ADMIN_REQUIRED');
  });

  it('requires authentication and prevents an administrator from deleting themself', async () => {
    const unauthenticated = await request(app).get('/api/admin/users');
    expect(unauthenticated.status).toBe(401);

    const selfDelete = await request(app)
      .delete(`/api/admin/users/${admin.id}`)
      .set('Authorization', `Bearer ${adminToken()}`);
    expect(selfDelete.status).toBe(400);
    expect(selfDelete.body.error.code).toBe('SELF_DELETE_NOT_ALLOWED');
  });

  it('returns and updates selected user preferences', async () => {
    await pool.query('INSERT INTO medical_profiles (user_id, height_cm) VALUES ($1, 180)', [regularUser.id]);
    await pool.query(
      `INSERT INTO user_constraints (user_id, goal, diet_type, daily_budget, calorie_target, meal_timings)
       VALUES ($1, 'maintain', 'balanced', 20, 2000, $2)`,
      [regularUser.id, JSON.stringify({ breakfast: '08:00' })]
    );
    const profile = await request(app)
      .get(`/api/admin/users/${regularUser.id}`)
      .set('Authorization', `Bearer ${adminToken()}`);
    expect(profile.status).toBe(200);
    expect(Number(profile.body.user.medicalProfile.height_cm)).toBe(180);
    expect(profile.body.user.preferences.diet_type).toBe('balanced');

    const update = await request(app)
      .put(`/api/admin/users/${regularUser.id}/preferences`)
      .set('Authorization', `Bearer ${adminToken()}`)
      .send({
        goal: 'weight-loss',
        diet_type: 'vegan',
        daily_budget: 18,
        calorie_target: 1800,
        meal_timings: { breakfast: '07:00', lunch: '12:00', dinner: '18:00' },
      });
    expect(update.status).toBe(200);
    expect(update.body.preferences.goal).toBe('weight-loss');
  });

  it('deletes a selected user and cascades owned records', async () => {
    await pool.query('INSERT INTO medical_profiles (user_id, height_cm) VALUES ($1, 180)', [regularUser.id]);
    const response = await request(app)
      .delete(`/api/admin/users/${regularUser.id}`)
      .set('Authorization', `Bearer ${adminToken()}`);
    expect(response.status).toBe(200);

    const remaining = await pool.query('SELECT id FROM users WHERE id = $1', [regularUser.id]);
    const profile = await pool.query('SELECT user_id FROM medical_profiles WHERE user_id = $1', [regularUser.id]);
    expect(remaining.rows).toHaveLength(0);
    expect(profile.rows).toHaveLength(0);
  });
});
