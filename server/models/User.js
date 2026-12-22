import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { isValidTimezone } from '../utils/timezone.js';

// Cheap hashing in tests only; 12 rounds everywhere else.
const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 12;

export const ROLES = ['admin', 'user'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'user' },
    timezone: {
      type: String,
      default: 'UTC',
      validate: { validator: isValidTimezone, message: 'Invalid timezone' },
    },
    isActive: { type: Boolean, default: true },
    customSessionTypes: { type: [{ type: String, trim: true, maxlength: 40 }], default: [] },
    // Bumped on password change/reset; sessions signed with an older value stop working.
    tokenVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.passwordHash;
        delete ret.tokenVersion;
        return ret;
      },
    },
  },
);

userSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
};

/** Sign out every existing session (call before issuing a new cookie, if any). */
userSchema.methods.revokeSessions = function revokeSessions() {
  this.tokenVersion = (this.tokenVersion || 0) + 1;
};

userSchema.methods.checkPassword = function checkPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
