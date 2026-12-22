import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

export const MEDIA_KINDS = ['youtube', 'video', 'link'];

const mediaSchema = new mongoose.Schema({
  kind: { type: String, enum: MEDIA_KINDS, required: true },
  url: { type: String, required: true, trim: true, maxlength: 500 },
  // Cloudinary public id for uploaded videos owned by this exercise (null for copies/links).
  publicId: { type: String, default: null },
  title: { type: String, trim: true, maxlength: 100, default: '' },
});

const exerciseSchema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    cues: { type: String, trim: true, maxlength: 1000, default: '' }, // form tips, one per line
    media: { type: [mediaSchema], default: [] },
    shared: { type: Boolean, default: false, index: true }, // admin-only: visible to every user
  },
  { timestamps: true, toJSON: { virtuals: true, versionKey: false } },
);

export const Exercise = mongoose.models.Exercise || mongoose.model('Exercise', exerciseSchema);
