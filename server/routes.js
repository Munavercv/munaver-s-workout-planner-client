import * as auth from './controllers/auth.controller.js';
import * as admin from './controllers/admin.controller.js';
import * as plans from './controllers/plans.controller.js';
import * as days from './controllers/days.controller.js';
import * as changes from './controllers/changes.controller.js';
import * as imports from './controllers/imports.controller.js';
import * as exercises from './controllers/exercises.controller.js';

/**
 * Every API route, matched in order (first match wins), paths relative to /api.
 *   auth:      'user' (any signed-in user) | 'admin'
 *   rateLimit: count against the per-IP sign-in limit
 *   params / query / body: zod schemas; the parsed values replace the raw ones
 *   db:        false to skip connecting to MongoDB
 */
export const routes = [
  { method: 'GET', path: '/health', db: false, handler: (req, res) => res.json({ ok: true, time: new Date().toISOString() }) },

  // Auth
  { method: 'POST', path: '/auth/register', rateLimit: true, body: auth.registerSchema, handler: auth.register },
  { method: 'POST', path: '/auth/login', rateLimit: true, body: auth.loginSchema, handler: auth.login },
  { method: 'POST', path: '/auth/logout', db: false, handler: auth.logout },
  { method: 'GET', path: '/auth/me', auth: 'user', handler: auth.me },
  { method: 'PATCH', path: '/auth/me', auth: 'user', body: auth.updateMeSchema, handler: auth.updateMe },
  { method: 'POST', path: '/auth/me/password', auth: 'user', body: auth.changePasswordSchema, handler: auth.changePassword },

  // Admin
  { method: 'GET', path: '/admin/users', auth: 'admin', handler: admin.listUsers },
  { method: 'PATCH', path: '/admin/users/:id', auth: 'admin', body: admin.updateUserSchema, handler: admin.updateUser },
  { method: 'DELETE', path: '/admin/users/:id', auth: 'admin', handler: admin.deleteUser },
  { method: 'POST', path: '/admin/users/:id/reset-password', auth: 'admin', handler: admin.resetPassword },
  { method: 'GET', path: '/admin/invites', auth: 'admin', handler: admin.listInvites },
  { method: 'POST', path: '/admin/invites', auth: 'admin', body: admin.createInviteSchema, handler: admin.createInvite },
  { method: 'DELETE', path: '/admin/invites/:id', auth: 'admin', handler: admin.deleteInvite },

  // Plans (templates first so "templates" isn't read as an id)
  { method: 'GET', path: '/plans/templates', auth: 'user', handler: plans.listTemplates },
  { method: 'POST', path: '/plans/templates/:id/copy', auth: 'user', handler: plans.copyTemplate },
  { method: 'GET', path: '/plans', auth: 'user', handler: plans.listPlans },
  { method: 'POST', path: '/plans', auth: 'user', body: plans.createPlanSchema, handler: plans.createPlan },
  { method: 'GET', path: '/plans/:id', auth: 'user', handler: plans.getPlan },
  { method: 'PUT', path: '/plans/:id', auth: 'user', body: plans.updatePlanSchema, handler: plans.updatePlan },
  { method: 'DELETE', path: '/plans/:id', auth: 'user', handler: plans.deletePlan },
  { method: 'POST', path: '/plans/:id/activate', auth: 'user', handler: plans.activate },
  { method: 'POST', path: '/plans/:id/deactivate', auth: 'user', handler: plans.deactivate },
  { method: 'POST', path: '/plans/:id/duplicate', auth: 'user', handler: plans.duplicate },

  // Today, any day, logging, history
  { method: 'GET', path: '/today', auth: 'user', handler: days.today },
  { method: 'GET', path: '/days/:date', auth: 'user', params: days.dateParams, handler: days.day },
  { method: 'PUT', path: '/logs/:date/:sessionId', auth: 'user', params: days.logParams, body: days.updateLogSchema, handler: days.updateLog },
  { method: 'POST', path: '/logs/:date/extra', auth: 'user', params: days.dateParams, body: changes.extraSchema, handler: changes.createExtra },
  { method: 'DELETE', path: '/logs/:date/:sessionId', auth: 'user', params: days.logParams, handler: changes.deleteExtra },
  { method: 'PUT', path: '/changes/:date/:sessionId', auth: 'user', params: days.logParams, body: changes.changeSchema, handler: changes.putChange },
  { method: 'DELETE', path: '/changes/:date/:sessionId', auth: 'user', params: days.logParams, handler: changes.deleteChange },
  { method: 'POST', path: '/breaks', auth: 'user', body: changes.breakSchema, handler: changes.createBreak },
  { method: 'POST', path: '/breaks/:id/end', auth: 'user', params: changes.breakParams, handler: changes.endBreak },
  { method: 'DELETE', path: '/breaks/:id', auth: 'user', params: changes.breakParams, handler: changes.deleteBreak },
  { method: 'POST', path: '/imports/preview', auth: 'user', body: imports.previewSchema, handler: imports.preview },
  { method: 'GET', path: '/upcoming', auth: 'user', handler: changes.upcoming },
  { method: 'GET', path: '/history', auth: 'user', query: days.historyQuery, handler: days.history },
  { method: 'GET', path: '/analytics', auth: 'user', query: days.historyQuery, handler: days.analytics },
  { method: 'GET', path: '/stats', auth: 'user', handler: days.stats },

  // Exercise library + media
  { method: 'GET', path: '/exercises', auth: 'user', query: exercises.listQuery, handler: exercises.list },
  { method: 'POST', path: '/exercises', auth: 'user', body: exercises.exerciseSchema, handler: exercises.create },
  { method: 'GET', path: '/exercises/:id', auth: 'user', handler: exercises.get },
  { method: 'PUT', path: '/exercises/:id', auth: 'user', body: exercises.updateExerciseSchema, handler: exercises.update },
  { method: 'DELETE', path: '/exercises/:id', auth: 'user', handler: exercises.remove },
  { method: 'POST', path: '/exercises/:id/copy', auth: 'user', handler: exercises.copy },
  { method: 'GET', path: '/media/config', auth: 'user', handler: exercises.mediaConfig },
  { method: 'POST', path: '/media/sign', auth: 'user', handler: exercises.signMediaUpload },
];
