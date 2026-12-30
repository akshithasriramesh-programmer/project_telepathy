import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  buildSlotKey,
  CAMPUS_DESK_PHONE,
  DEPARTMENTS,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  maskPhoneNumber,
  STAFF_DESIGNATIONS,
  STUDENT_YEARS,
  type BookingValidationResponse,
  type CallChallengeResponse,
  type CallConfirmResponse,
  type Classroom,
  type RegistrationValidationResponse,
  type TimeSlot,
} from './shared/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OTP_HMAC_SECRET = process.env.VERIFICATION_SECRET || crypto.randomBytes(32).toString('hex');
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

const TIME_SLOTS: TimeSlot[] = [
  { id: 'slot-0800', label: '08:00 – 09:00', start: '08:00', end: '09:00' },
  { id: 'slot-0900', label: '09:00 – 10:00', start: '09:00', end: '10:00' },
  { id: 'slot-1000', label: '10:00 – 11:00', start: '10:00', end: '11:00' },
  { id: 'slot-1100', label: '11:00 – 12:00', start: '11:00', end: '12:00' },
  { id: 'slot-1200', label: '12:00 – 13:00', start: '12:00', end: '13:00' },
  { id: 'slot-1300', label: '13:00 – 14:00', start: '13:00', end: '14:00' },
  { id: 'slot-1400', label: '14:00 – 15:00', start: '14:00', end: '15:00' },
  { id: 'slot-1500', label: '15:00 – 16:00', start: '15:00', end: '16:00' },
  { id: 'slot-1600', label: '16:00 – 17:00', start: '16:00', end: '17:00' },
  { id: 'slot-1700', label: '17:00 – 18:00', start: '17:00', end: '18:00' },
];

const SAMPLE_CLASSROOMS: Classroom[] = [
  {
    id: 'hall-a101',
    code: 'A-101',
    name: 'North Lecture Hall',
    building: 'Science Wing',
    floor: 'Floor 1',
    capacity: 120,
    roomType: 'Lecture Hall',
    equipment: ['Dual 4K Projectors', 'Lecture Capture', 'Wireless Mic', 'Tiered Oak Seating'],
    description:
      'Daylight-lit tiered auditorium suited for large cohort lectures, departmental colloquiums, and recorded keynote sessions.',
    imageUrl: '/src/assets/images/classroom_hall_a101_1798609786547.jpg',
    isActive: true,
  },
  {
    id: 'lab-b204',
    code: 'B-204',
    name: 'Systems Computing Lab',
    building: 'Engineering Block',
    floor: 'Floor 2',
    capacity: 42,
    roomType: 'Computer Lab',
    equipment: ['42 Workstations', 'Dual-Boot Linux/Win', 'Overhead Display', 'Fiber LAN'],
    description:
      'Structured workstation lab designed for programming practicals, database workshops, and supervised online assessments.',
    imageUrl: '/src/assets/images/classroom_lab_b204_1798609787412.jpg',
    isActive: true,
  },
  {
    id: 'studio-c302',
    code: 'C-302',
    name: 'Collaborative Design Studio',
    building: 'Innovation Center',
    floor: 'Floor 3',
    capacity: 30,
    roomType: 'Design Studio',
    equipment: ['Modular Pod Tables', 'Interactive Smartboard', 'Glass Whiteboards', 'Model Storage'],
    description:
      'Flexible group workspace with movable birch pods and full-height writable glass walls for studios and team sprints.',
    imageUrl: '/src/assets/images/classroom_studio_c302_1798609788806.jpg',
    isActive: true,
  },
  {
    id: 'room-a105',
    code: 'A-105',
    name: 'Interactive Seminar Room',
    building: 'Science Wing',
    floor: 'Floor 1',
    capacity: 36,
    roomType: 'Seminar Room',
    equipment: ['4K Touch Wall', 'Ceiling Array Audio', 'Ergonomic Seating', 'HDMI/USB-C Dock'],
    description:
      'Bright flat-floor classroom ideal for discussion-based tutorials, case reviews, and hybrid seminar presentations.',
    imageUrl: '/src/assets/images/classroom_room_a105_1798609789460.jpg',
    isActive: true,
  },
  {
    id: 'seminar-d110',
    code: 'D-110',
    name: 'Executive Conference Suite',
    building: 'Founders Hall',
    floor: 'Floor 1',
    capacity: 18,
    roomType: 'Seminar Room',
    equipment: ['Video Conference Bar', 'Ash Board Table', 'Acoustic Panels', 'Daylight Blinds'],
    description:
      'Quiet boardroom-style seminar room built for thesis defenses, faculty committee meetings, and remote guest panels.',
    imageUrl: '/src/assets/images/classroom_seminar_d110_1798609787701.jpg',
    isActive: true,
  },
  {
    id: 'lab-b209',
    code: 'B-209',
    name: 'Robotics & IoT Lab',
    building: 'Engineering Block',
    floor: 'Floor 2',
    capacity: 24,
    roomType: 'Hardware Lab',
    equipment: ['12 Workbenches', 'Oscilloscopes', 'Overhead Power Rails', 'Diagnostic Screen'],
    description:
      'Dedicated electronics and embedded hardware studio equipped with retractable power conduits and test instruments.',
    imageUrl: '/src/assets/images/classroom_lab_b209_1798609789947.jpg',
    isActive: true,
  },
];

interface StoredCallChallenge {
  challengeId: string;
  uid: string;
  slotKey: string;
  maskedPhone: string;
  otpHash: Buffer;
  attempts: number;
  createdAtMs: number;
  expiresAtMs: number;
  verified: boolean;
}

const callChallenges = new Map<string, StoredCallChallenge>();
const lastChallengeByUserSlot = new Map<string, number>();

function hashCode(challengeId: string, code: string): Buffer {
  return crypto.createHmac('sha256', OTP_HMAC_SECRET).update(`${challengeId}:${code}`).digest();
}

function pruneExpiredChallenges() {
  const now = Date.now();
  for (const [id, item] of callChallenges.entries()) {
    if (now > item.expiresAtMs + 60_000) {
      callChallenges.delete(id);
    }
  }
}

function sanitizeText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

function containsUnsafeMarkup(value: string): boolean {
  return /[<>]/.test(value) || /javascript:/i.test(value);
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!FIELD_PATTERNS.date.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (y < 2024 || y > 2035) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function createRateLimiter(options: { windowMs: number; maxRequests: number; message: string }) {
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const timestamps = (buckets.get(ip) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: options.message,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    timestamps.push(now);
    buckets.set(ip, timestamps);
    next();
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers compatible with Google Sign-In popups and preview frames
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '32kb' }));

  const generalApiLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 120,
    message: 'Too many requests. Please wait a moment and try again.',
  });

  const verificationLimiter = createRateLimiter({
    windowMs: 5 * 60_000,
    maxRequests: 18,
    message: 'Too many verification attempts. Please wait a few minutes before retrying.',
  });

  app.use('/api', generalApiLimiter);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'ClassSlots API',
      timestamp: new Date().toISOString(),
      classroomCount: SAMPLE_CLASSROOMS.length,
      timeSlotCount: TIME_SLOTS.length,
      securityControls: {
        rateLimiting: 'active',
        securityHeaders: 'active',
        otpHashing: 'hmac-sha256',
        slotConflictLock: 'deterministic-id',
      },
    });
  });

  app.get('/api/time-slots', (_req: Request, res: Response) => {
    res.json({
      timeSlots: TIME_SLOTS,
      count: TIME_SLOTS.length,
    });
  });

  app.get('/api/classrooms/catalog', (req: Request, res: Response) => {
    const building = typeof req.query.building === 'string' ? sanitizeText(req.query.building) : '';
    const minCapacityRaw = typeof req.query.minCapacity === 'string' ? Number(req.query.minCapacity) : 0;
    const minCapacity = Number.isFinite(minCapacityRaw) && minCapacityRaw > 0 ? minCapacityRaw : 0;

    const filtered = SAMPLE_CLASSROOMS.filter((room) => {
      if (building && building !== 'All' && room.building !== building) return false;
      if (minCapacity > 0 && room.capacity < minCapacity) return false;
      return true;
    });

    const buildings = Array.from(new Set(SAMPLE_CLASSROOMS.map((r) => r.building)));

    res.json({
      classrooms: filtered,
      buildings,
      timeSlots: TIME_SLOTS,
      total: SAMPLE_CLASSROOMS.length,
    });
  });

  app.post('/api/registration/validate', (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const errors: Record<string, string> = {};

    const accountType = body.accountType === 'staff' ? 'staff' : body.accountType === 'student' ? 'student' : null;
    const displayName = sanitizeText(body.displayName);
    const campusId = sanitizeText(body.campusId).toUpperCase();
    const department = sanitizeText(body.department);
    const academicYearOrTitle = sanitizeText(body.academicYearOrTitle);
    const phoneNumber = sanitizeText(body.phoneNumber);

    if (!accountType) {
      errors.accountType = 'Select either Student or Staff registration.';
    }

    if (
      displayName.length < FIELD_LIMITS.displayNameMin ||
      displayName.length > FIELD_LIMITS.displayNameMax ||
      containsUnsafeMarkup(displayName)
    ) {
      errors.displayName = `Enter a valid full name (${FIELD_LIMITS.displayNameMin}–${FIELD_LIMITS.displayNameMax} characters, no HTML symbols).`;
    }

    if (
      campusId.length < FIELD_LIMITS.campusIdMin ||
      campusId.length > FIELD_LIMITS.campusIdMax ||
      !FIELD_PATTERNS.campusId.test(campusId)
    ) {
      errors.campusId =
        accountType === 'staff'
          ? 'Enter a valid Staff Employee ID (letters, numbers, hyphens).'
          : 'Enter a valid Student Roll Number (letters, numbers, hyphens).';
    }

    if (!DEPARTMENTS.includes(department as (typeof DEPARTMENTS)[number])) {
      errors.department = 'Choose a valid campus department.';
    }

    if (accountType === 'student' && !STUDENT_YEARS.includes(academicYearOrTitle as (typeof STUDENT_YEARS)[number])) {
      errors.academicYearOrTitle = 'Select your current academic year.';
    }

    if (
      accountType === 'staff' &&
      !STAFF_DESIGNATIONS.includes(academicYearOrTitle as (typeof STAFF_DESIGNATIONS)[number])
    ) {
      errors.academicYearOrTitle = 'Select your staff designation.';
    }

    const digitsOnly = phoneNumber.replace(/\D/g, '');
    if (
      !FIELD_PATTERNS.phone.test(phoneNumber) ||
      digitsOnly.length < 7 ||
      digitsOnly.length > 15
    ) {
      errors.phoneNumber = 'Enter a valid mobile phone number (7–15 digits) for pre-confirmation call verification.';
    }

    const valid = Object.keys(errors).length === 0 && accountType !== null;
    const response: RegistrationValidationResponse = valid
      ? {
          valid: true,
          errors: {},
          normalized: {
            accountType,
            displayName,
            campusId,
            department,
            academicYearOrTitle,
            phoneNumber,
          },
        }
      : {
          valid: false,
          errors,
        };

    res.status(valid ? 200 : 400).json(response);
  });

  app.post('/api/bookings/validate', (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const errors: Record<string, string> = {};

    const classroomId = sanitizeText(body.classroomId);
    const date = sanitizeText(body.date);
    const slotId = sanitizeText(body.slotId);
    const title = sanitizeText(body.title);
    const department = sanitizeText(body.department);
    const notes = sanitizeText(body.notes);
    const attendeeCount = typeof body.attendeeCount === 'number' ? Math.floor(body.attendeeCount) : NaN;
    const customMaxCapacity =
      typeof body.maxCapacity === 'number' && Number.isFinite(body.maxCapacity) && body.maxCapacity > 0
        ? Math.min(Math.floor(body.maxCapacity), FIELD_LIMITS.maxCapacity)
        : null;

    if (!classroomId || classroomId.length > FIELD_LIMITS.idMax || !FIELD_PATTERNS.id.test(classroomId)) {
      errors.classroomId = 'Select a valid classroom.';
    }

    const catalogRoom = SAMPLE_CLASSROOMS.find((room) => room.id === classroomId);
    const maxCapacity = catalogRoom ? catalogRoom.capacity : customMaxCapacity;

    if (!isValidCalendarDate(date)) {
      errors.date = 'Choose a valid calendar date (YYYY-MM-DD).';
    }

    const validSlot = TIME_SLOTS.some((slot) => slot.id === slotId);
    if (!validSlot) {
      errors.slotId = 'Select a valid hourly time slot.';
    }

    if (
      title.length < FIELD_LIMITS.bookingTitleMin ||
      title.length > FIELD_LIMITS.bookingTitleMax ||
      containsUnsafeMarkup(title)
    ) {
      errors.title = `Session title must be ${FIELD_LIMITS.bookingTitleMin}–${FIELD_LIMITS.bookingTitleMax} plain text characters.`;
    }

    if (department.length < 2 || department.length > FIELD_LIMITS.departmentMax || containsUnsafeMarkup(department)) {
      errors.department = 'Select a valid department.';
    }

    if (!Number.isFinite(attendeeCount) || attendeeCount < 1) {
      errors.attendeeCount = 'Enter at least 1 attendee.';
    } else if (maxCapacity !== null && attendeeCount > maxCapacity) {
      errors.attendeeCount = `Attendee count exceeds room capacity (${maxCapacity} seats).`;
    } else if (attendeeCount > FIELD_LIMITS.maxCapacity) {
      errors.attendeeCount = `Attendee count cannot exceed ${FIELD_LIMITS.maxCapacity}.`;
    }

    if (notes.length > FIELD_LIMITS.bookingNotesMax || containsUnsafeMarkup(notes)) {
      errors.notes = `Notes must be plain text under ${FIELD_LIMITS.bookingNotesMax} characters.`;
    }

    const valid = Object.keys(errors).length === 0;
    const response: BookingValidationResponse = valid
      ? {
          valid: true,
          errors: {},
          slotKey: buildSlotKey(classroomId, date, slotId),
          normalized: {
            classroomId,
            date,
            slotId,
            title,
            department,
            attendeeCount,
            notes,
          },
        }
      : {
          valid: false,
          errors,
        };

    res.status(valid ? 200 : 400).json(response);
  });

  app.post('/api/verification/initiate-call', verificationLimiter, (req: Request, res: Response) => {
    pruneExpiredChallenges();
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const uid = sanitizeText(body.uid);
    const classroomId = sanitizeText(body.classroomId);
    const date = sanitizeText(body.date);
    const slotId = sanitizeText(body.slotId);
    const phoneNumber = sanitizeText(body.phoneNumber);

    if (!uid || !FIELD_PATTERNS.id.test(uid)) {
      res.status(400).json({ error: 'Valid signed-in user ID is required.' });
      return;
    }
    if (!classroomId || !FIELD_PATTERNS.id.test(classroomId) || !isValidCalendarDate(date)) {
      res.status(400).json({ error: 'Valid classroom and date are required.' });
      return;
    }
    if (!TIME_SLOTS.some((slot) => slot.id === slotId)) {
      res.status(400).json({ error: 'Select a valid time slot.' });
      return;
    }
    const digitsOnly = phoneNumber.replace(/\D/g, '');
    if (!FIELD_PATTERNS.phone.test(phoneNumber) || digitsOnly.length < 7 || digitsOnly.length > 15) {
      res.status(400).json({ error: 'Add a valid phone number in your registration profile first.' });
      return;
    }

    const slotKey = buildSlotKey(classroomId, date, slotId);
    const cooldownKey = `${uid}:${slotKey}`;
    const lastSent = lastChallengeByUserSlot.get(cooldownKey) || 0;
    const now = Date.now();

    if (now - lastSent < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (now - lastSent)) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSeconds}s before requesting another verification call.`,
        retryAfterSeconds: waitSeconds,
      });
      return;
    }

    const challengeId = `call_${crypto.randomBytes(6).toString('hex')}`;
    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAtMs = now + CHALLENGE_TTL_MS;

    callChallenges.set(challengeId, {
      challengeId,
      uid,
      slotKey,
      maskedPhone: maskPhoneNumber(phoneNumber),
      otpHash: hashCode(challengeId, code),
      attempts: 0,
      createdAtMs: now,
      expiresAtMs,
      verified: false,
    });
    lastChallengeByUserSlot.set(cooldownKey, now);

    const payload: CallChallengeResponse = {
      challengeId,
      maskedPhone: maskPhoneNumber(phoneNumber),
      expiresAt: new Date(expiresAtMs).toISOString(),
      resendAfterSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      deliveryMode: 'simulated_preview',
      campusDeskNumber: CAMPUS_DESK_PHONE,
      // Returned when no external PSTN/voice carrier is configured so users can complete the verification flow.
      previewCode: process.env.TWILIO_ACCOUNT_SID ? undefined : code,
    };

    res.status(200).json(payload);
  });

  app.post('/api/verification/confirm-call', verificationLimiter, (req: Request, res: Response) => {
    pruneExpiredChallenges();
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    const challengeId = sanitizeText(body.challengeId);
    const uid = sanitizeText(body.uid);
    const code = sanitizeText(body.code).replace(/\D/g, '');

    const stored = callChallenges.get(challengeId);
    if (!stored || stored.uid !== uid) {
      res.status(404).json({
        verified: false,
        error: 'Verification call session not found. Request a new call.',
      } satisfies CallConfirmResponse);
      return;
    }

    if (Date.now() > stored.expiresAtMs) {
      callChallenges.delete(challengeId);
      res.status(410).json({
        verified: false,
        error: 'This verification code has expired. Request a new call.',
      } satisfies CallConfirmResponse);
      return;
    }

    if (stored.attempts >= MAX_VERIFY_ATTEMPTS) {
      callChallenges.delete(challengeId);
      res.status(429).json({
        verified: false,
        error: 'Maximum verification attempts exceeded. Request a new call.',
      } satisfies CallConfirmResponse);
      return;
    }

    if (code.length !== 6) {
      res.status(400).json({
        verified: false,
        error: 'Enter the 6-digit verification code from your call.',
        attemptsRemaining: MAX_VERIFY_ATTEMPTS - stored.attempts,
      } satisfies CallConfirmResponse);
      return;
    }

    const candidateHash = hashCode(challengeId, code);
    const match =
      candidateHash.length === stored.otpHash.length &&
      crypto.timingSafeEqual(candidateHash, stored.otpHash);

    if (!match) {
      stored.attempts += 1;
      const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - stored.attempts);
      if (remaining === 0) {
        callChallenges.delete(challengeId);
      }
      res.status(400).json({
        verified: false,
        error:
          remaining > 0
            ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Maximum verification attempts exceeded. Request a new call.',
        attemptsRemaining: remaining,
      } satisfies CallConfirmResponse);
      return;
    }

    stored.verified = true;
    const verificationRef = challengeId.slice(0, 17);
    const verificationToken = crypto
      .createHmac('sha256', OTP_HMAC_SECRET)
      .update(`${verificationRef}:${uid}:${stored.slotKey}`)
      .digest('hex')
      .slice(0, 24);

    // Consume the one-time challenge after successful verification
    callChallenges.delete(challengeId);

    res.status(200).json({
      verified: true,
      verificationRef,
      verificationToken,
    } satisfies CallConfirmResponse);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.resolve(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClassSlots server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
