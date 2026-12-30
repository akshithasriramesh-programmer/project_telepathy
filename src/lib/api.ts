import type {
  BookingValidationRequest,
  BookingValidationResponse,
  CallChallengeResponse,
  CallConfirmResponse,
  Classroom,
  RegistrationValidationRequest,
  RegistrationValidationResponse,
  TimeSlot,
} from '../../shared/types.ts';

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  classroomCount: number;
  timeSlotCount: number;
  securityControls?: {
    rateLimiting: string;
    securityHeaders: string;
    otpHashing: string;
    slotConflictLock: string;
  };
}

export interface CatalogResponse {
  classrooms: Classroom[];
  buildings: string[];
  timeSlots: TimeSlot[];
  total: number;
}

export interface TimeSlotsResponse {
  timeSlots: TimeSlot[];
  count: number;
}

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg =
      body && typeof body.error === 'string'
        ? body.error
        : body && typeof body.message === 'string'
          ? body.message
          : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
  return readJson<HealthResponse>(res);
}

export async function fetchClassroomCatalog(params?: {
  building?: string;
  minCapacity?: number;
}): Promise<CatalogResponse> {
  const query = new URLSearchParams();
  if (params?.building && params.building !== 'All') {
    query.set('building', params.building);
  }
  if (params?.minCapacity && params.minCapacity > 0) {
    query.set('minCapacity', String(params.minCapacity));
  }
  const qs = query.toString();
  const res = await fetch(`/api/classrooms/catalog${qs ? `?${qs}` : ''}`);
  return readJson<CatalogResponse>(res);
}

export async function fetchTimeSlots(): Promise<TimeSlotsResponse> {
  const res = await fetch('/api/time-slots');
  return readJson<TimeSlotsResponse>(res);
}

export async function validateRegistrationWithServer(
  payload: RegistrationValidationRequest,
): Promise<RegistrationValidationResponse> {
  const res = await fetch('/api/registration/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as RegistrationValidationResponse;
}

export async function validateBookingWithServer(
  payload: BookingValidationRequest & { maxCapacity?: number },
): Promise<BookingValidationResponse> {
  const res = await fetch('/api/bookings/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as BookingValidationResponse;
}

export async function initiatePhoneVerificationCall(payload: {
  uid: string;
  classroomId: string;
  date: string;
  slotId: string;
  phoneNumber: string;
}): Promise<CallChallengeResponse> {
  const res = await fetch('/api/verification/initiate-call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJson<CallChallengeResponse>(res);
}

export async function confirmPhoneVerificationCode(payload: {
  challengeId: string;
  uid: string;
  code: string;
}): Promise<CallConfirmResponse> {
  const res = await fetch('/api/verification/confirm-call', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as CallConfirmResponse;
}
