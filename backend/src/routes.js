import { Router } from 'express';
import authRoutes from './modules/auth/auth.routes.js';
import userRoutes from './modules/users/user.routes.js';
import tournamentRoutes from './modules/tournaments/tournament.routes.js';
import teamRoutes from './modules/teams/team.routes.js';
import matchRoutes from './modules/matches/match.routes.js';
import broadcastRoutes from './modules/broadcasts/broadcast.routes.js';
import videoRoutes from './modules/videos/video.routes.js';
import videoQueueRoutes from './modules/videos/videoQueue.routes.js';
import youtubeRoutes from './modules/youtube/youtube.routes.js';
import systemRoutes from './modules/system/system.routes.js';
import { systemMonitoringRouter, alertRouter } from './modules/monitoring/monitoring.routes.js';
import auditRoutes from './modules/audit/audit.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/tournaments', tournamentRoutes);
router.use('/teams', teamRoutes);
router.use('/matches/:matchId/broadcasts', broadcastRoutes);
router.use('/matches/:matchId/broadcast', broadcastRoutes); // SRS endpoint name: POST /api/matches/:id/broadcast
router.use('/matches/:matchId/videos', videoRoutes);
router.use('/matches', matchRoutes);
router.use('/videos', videoQueueRoutes);
router.use('/youtube', youtubeRoutes);
router.use('/system', systemRoutes);
router.use('/system', systemMonitoringRouter);
router.use('/alerts', alertRouter);
router.use('/audit-logs', auditRoutes);

export default router;
