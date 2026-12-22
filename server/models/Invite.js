import crypto from 'node:crypto';
import mongoose from 'mongoose';

// No 0/O/1/I/L to keep codes easy to read and type on a phone.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Generate a readable code like "K7QF-2MXP". */
export function generateInviteCode() {
  const bytes = crypto.randomBytes(8);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** Normalise user-typed codes: uppercase, strip spaces, add the dash if missing. */
export function normalizeInviteCode(input) {
  const raw = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
}

const inviteSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    note: { type: String, trim: true, maxlength: 80 }, // e.g. "For Rahul"
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    usedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  },
);

export const Invite = mongoose.models.Invite || mongoose.model('Invite', inviteSchema);
