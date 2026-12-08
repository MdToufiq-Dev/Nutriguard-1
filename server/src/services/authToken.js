import jwt from 'jsonwebtoken';
import config from '../config/env.js';

export const getToken = (user) => jwt.sign(
  { userId: user.id, email: user.email, role: user.role || 'user' },
  config.jwtSecret,
  { expiresIn: config.jwtExpiresIn }
);

export const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  country: user.country,
  age: user.age,
  phone: user.phone,
  isVerified: user.is_verified,
  role: user.role || 'user',
});
