/**
 * Service for medical profile API interactions.
 */

import * as api from './api.js';

/**
 * Fetch the current user's medical profile.
 */
export async function getProfile() {
  return await api.get('/auth/medical-profile');
}

/**
 * Save or update the current user's medical profile.
 */
export async function saveProfile(payload) {
  return await api.put('/auth/medical-profile', payload);
}
