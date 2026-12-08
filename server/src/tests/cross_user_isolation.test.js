import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import pool from '../db/pool.js';
import config from '../config/env.js';
import jwt from 'jsonwebtoken';
import { truncateDatabase } from './setup.js';

describe('Cross-User Isolation', () => {
  const userAId = 'user-a';
  const userBId = 'user-b';
  const userAEmail = 'a@example.com';
  const userBEmail = 'b@example.com';

  const authHeaderA = () => `Bearer ${jwt.sign({ userId: userAId, email: userAEmail }, config.jwtSecret)}`;
  const authHeaderB = () => `Bearer ${jwt.sign({ userId: userBId, email: userBEmail }, config.jwtSecret)}`;

  beforeEach(async () => {
    await truncateDatabase();

    // Create users
    await pool.query('INSERT INTO users (id, email) VALUES ($1, $2)', [userAId, userAEmail]);
    await pool.query('INSERT INTO users (id, email) VALUES ($1, $2)', [userBId, userBEmail]);
  });

  it('should not allow User B to access User A\'s plan', async () => {
    // 1. Create a plan as User A
    const planData = {
      id: 'plan-a',
      goal: 'muscle-gain',
      diet_type: 'high-protein',
      duration: 7,
      daily_budget: 20.00,
      calorie_target: 2000,
      start_date: '2026-10-25',
      end_date: '2026-11-01',
    };

    const postRes = await request(app)
      .post('/api/plans')
      .set('Authorization', authHeaderA())
      .send(planData);

    expect(postRes.status).toBe(201);

    // 2. Attempt to GET the plan as User B
    const getRes = await request(app)
      .get(`/api/plans/${planData.id}`)
      .set('Authorization', authHeaderB());

    // Expect 404 (Not Found) as the plan does not belong to User B
    expect(getRes.status).toBe(404);
  });
});
