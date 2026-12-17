const mongoose = require('mongoose');
const User = require('../models/UserModel');
const Admin = require('../models/admin/adminModel');
const { generateAccessToken, generateRefreshToken } = require('../services/security/tokenService');
const { generateHashPassword } = require('../services/security/encryptService');

const createTestUser = async (overrides = {}) => {
  const defaultUser = {
    uid: new mongoose.Types.ObjectId().toString(),
    user_name: 'Test User',
    user_handle: `testuser_${Date.now()}`,
    email: `test${Date.now()}@example.com`,
    password: await generateHashPassword('Password123!'),
    isVerified: true,
    isDoctor: false,
    ...overrides
  };
  
  const user = await User.create(defaultUser);
  return user;
};

const createTestAdmin = async (overrides = {}) => {
  const defaultAdmin = {
    user_name: 'Test Admin',
    user_handle: `testadmin_${Date.now()}`,
    email: `admin${Date.now()}@example.com`,
    password: await generateHashPassword('AdminPass123!'),
    isVerified: true,
    signature_url: 'https://example.com/sig.png',
    permissions: ['ALL'],
    ...overrides
  };
  
  const admin = await Admin.create(defaultAdmin);
  return admin;
};

const getAuthTokensForUser = async (user) => {
  const payload = { userId: user._id, role: user.isDoctor ? 'doctor' : 'user' };
  const { accessToken } = generateAccessToken(payload, '15m');
  const { refreshToken } = await generateRefreshToken(user._id, { role: payload.role }, '7d');
  return {
    accessToken,
    refreshToken,
  };
};

const getAuthTokensForAdmin = async (admin) => {
  const payload = { userId: admin._id, role: 'admin' };
  const { accessToken } = generateAccessToken(payload, '15m');
  const { refreshToken } = await generateRefreshToken(admin._id, { role: 'admin' }, '7d');
  return {
    accessToken,
    refreshToken,
  };
};

module.exports = {
  createTestUser,
  createTestAdmin,
  getAuthTokensForUser,
  getAuthTokensForAdmin
};
