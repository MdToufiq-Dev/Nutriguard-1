import jwt from 'jsonwebtoken';
import config from '../config/env.js';
import pool from '../db/pool.js';

export const requireAdmin = async (req, res, next) => {
  if (config.authMode === 'dev') return next();

  try {
    const result = await pool.query('SELECT role FROM users WHERE id = $1', [req.user?.id]);
    if (result.rows[0]?.role !== 'admin') {
      return res.status(403).json({
        error: {
          message: 'Administrator access required',
          code: 'ADMIN_REQUIRED',
          status: 403,
        },
      });
    }
    return next();
  } catch (error) {
    return next(error);
  }
};

export const auth = (req, res, next) => {
  // Dev mode bypass is retained only for legacy local API tests and demos.
  if (config.authMode === 'dev') {
    req.user = { id: config.devUserId, role: 'admin' };
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: {
        message: 'Unauthorized',
        code: 'UNAUTHORIZED',
        status: 401
      }
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = { id: decoded.userId, email: decoded.email, role: decoded.role || 'user' };
    next();
  } catch (err) {
    return res.status(401).json({
      error: {
        message: 'Invalid or expired token',
        code: 'UNAUTHORIZED',
        status: 401
      }
    });
  }
};
