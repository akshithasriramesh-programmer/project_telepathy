import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Phone,
  PhoneCall,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  CAMPUS_DESK_PHONE,
  DEPARTMENTS,
  FIELD_LIMITS,
  formatReadableDate,
  maskPhoneNumber,
  type Booking,
  type CallChallengeResponse,
  type Classroom,
  type TimeSlot,
  type UserProfile,
} from '../../shared/types.ts';
import {
  confirmPhoneVerificationCode,
  initiatePhoneVerificationCall,
  validateBookingWithServer,
} from '../lib/api.ts';

interface BookingDrawerProps {
  open: boolean;
  onClose: () => void;
  classroom: Classroom | null;
  slot: TimeSlot | null;
  date: string;
  existingBooking: Booking | null;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onOpenRegistration: () => void;
  onCreateBooking: (data: {
    classroomId: string;
    date: string;
    slotId: string;
    title: string;
    department: string;
    attendeeCount: number;
    notes: string;
    verificationRef: string;
  }) => Promise<void>;
  onUpdateBooking: (
    bookingId: string,
    data: {
      title: string;
      department: string;
      attendeeCount: number;
      notes: string;
    },
  ) => Promise<void>;
  onDeleteBooking: (bookingId: string) => Promise<void>;
}

export function BookingDrawer({
  open,
  onClose,
  classroom,
  slot,
  date,
  existingBooking,
  user,
  profile,
  isAdmin,
  onSignIn,
  onOpenRegistration,
  onCreateBooking,
  onUpdateBooking,
  onDeleteBooking,
}: BookingDrawerProps) {
  const [step, setStep] = useState<'details' | 'verify_call'>('details');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState<string>(DEPARTMENTS[0]);
  const [attendeeCount, setAttendeeCount] = useState('20');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const [normalizedDraft, setNormalizedDraft] = useState<{
    classroomId: string;
    date: string;
    slotId: string;
    title: string;
    department: string;
    attendeeCount: number;
    notes: string;
  } | null>(null);

  const [challenge, setChallenge] = useState<CallChallengeResponse | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [calling, setCalling] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const isOwner = Boolean(existingBooking && user && existingBooking.bookedByUid === user.uid);
  const canEdit = Boolean(existingBooking && (isOwner || isAdmin));
  const readOnlyOther = Boolean(existingBooking && !canEdit);
  const needsRegistration = Boolean(
    user && !existingBooking && (!profile || !profile.registrationComplete || !profile.phoneNumber),
  );

  useEffect(() => {
    if (!open) return;
    setStep('details');
    setErrors({});
    setSubmitError(null);
    setConfirmCancel(false);
    setNormalizedDraft(null);
    setChallenge(null);
    setOtpCode('');
    setCallError(null);
    setResendCooldown(0);
    if (existingBooking) {
      setTitle(existingBooking.title);
      setDepartment(existingBooking.department);
      setAttendeeCount(String(existingBooking.attendeeCount));
      setNotes(existingBooking.notes);
    } else {
      setTitle('');
      setDepartment(profile?.department || DEPARTMENTS[0]);
      const defaultSeats = classroom ? Math.min(20, classroom.capacity) : 15;
      setAttendeeCount(String(defaultSeats));
      setNotes('');
    }
  }, [open, existingBooking, classroom, profile?.department]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  if (!open || !classroom || !slot) return null;

  const handleStepOneSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setErrors({});

    const numericAttendees = Number(attendeeCount);
    setSubmitting(true);
    try {
      const validation = await validateBookingWithServer({
        classroomId: classroom.id,
        date,
        slotId: slot.id,
        title,
        department,
        attendeeCount: Number.isFinite(numericAttendees) ? numericAttendees : 0,
        notes,
        maxCapacity: classroom.capacity,
      });

      if (!validation.valid || !validation.normalized) {
        setErrors(validation.errors || { form: 'Please review the booking fields.' });
        return;
      }

      if (existingBooking && canEdit) {
        await onUpdateBooking(existingBooking.id, {
          title: validation.normalized.title,
          department: validation.normalized.department,
          attendeeCount: validation.normalized.attendeeCount,
          notes: validation.normalized.notes,
        });
        onClose();
        return;
      }

      setNormalizedDraft(validation.normalized);
      setStep('verify_call');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to validate booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestCall = async () => {
    if (!user || !profile || !normalizedDraft) return;
    setCalling(true);
    setCallError(null);
    setOtpCode('');
    try {
      const res = await initiatePhoneVerificationCall({
        uid: user.uid,
        classroomId: normalizedDraft.classroomId,
        date: normalizedDraft.date,
        slotId: normalizedDraft.slotId,
        phoneNumber: profile.phoneNumber,
      });
      setChallenge(res);
      setResendCooldown(res.resendAfterSeconds);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : 'Unable to start verification call.');
    } finally {
      setCalling(false);
    }
  };

  const handleVerifyAndBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !challenge || !normalizedDraft) return;
    setVerifying(true);
    setCallError(null);
    try {
      const confirmation = await confirmPhoneVerificationCode({
        challengeId: challenge.challengeId,
        uid: user.uid,
        code: otpCode,
      });

      if (!confirmation.verified || !confirmation.verificationRef) {
        setCallError(confirmation.error || 'Verification code could not be confirmed.');
        return;
      }

      await onCreateBooking({
        ...normalizedDraft,
        verificationRef: confirmation.verificationRef,
      });
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to finalize booking.';
      if (raw.includes('already') || raw.includes('exists') || raw.includes('PERMISSION_DENIED')) {
        setCallError(
          'This slot could not be reserved. It may have just been booked by someone else or requires a verified account.',
        );
      } else {
        setCallError(raw);
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!existingBooking) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onDeleteBooking(existingBooking.id);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to cancel reservation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-drawer-title"
    >
      <div
        className="fixed inset-0 bg-[#161129]/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-white border-l border-[#E6E1F2] shadow-2xl h-full flex flex-col">
        <div className="px-6 py-5 border-b border-[#E6E1F2] bg-[#F8F7FC] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-violet-800 font-medium">
              {classroom.code} · {classroom.building}
            </p>
            <h2 id="booking-drawer-title" className="text-lg font-bold text-[#161129] mt-0.5">
              {!existingBooking
                ? step === 'verify_call'
                  ? 'Phone Call Verification'
                  : `Reserve ${classroom.name}`
                : canEdit
                  ? 'Manage Reservation'
                  : 'Reserved Time Slot'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-9 h-9 inline-flex items-center justify-center text-[#5D5478] hover:text-[#161129] hover:bg-[#F3F0FF] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {!existingBooking && user && !needsRegistration && (
            <div className="flex items-center gap-3 text-xs font-medium">
              <span className={step === 'details' ? 'text-violet-700 font-semibold' : 'text-[#5C5473]'}>
                01. Session details
              </span>
              <span className="h-px flex-1 bg-[#E7E2F2]" aria-hidden="true" />
              <span className={step === 'verify_call' ? 'text-violet-700 font-semibold' : 'text-[#5C5473]'}>
                02. Phone verification
              </span>
            </div>
          )}

          <div className="bg-[#FAF9FD] border border-[#E7E2F2] rounded-xl p-4 space-y-2 text-sm text-[#18132B]">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-violet-600 shrink-0" />
              <span>{formatReadableDate(date)}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-violet-600 shrink-0" />
              <span className="font-mono tabular-nums">{slot.label}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-violet-600 shrink-0" />
              <span className="tabular-nums">Room capacity: {classroom.capacity} seats</span>
            </div>
          </div>

          {readOnlyOther && existingBooking ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-[#5C5473]">Session title</p>
                <p className="text-sm font-semibold text-[#18132B] mt-1">{existingBooking.title}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-[#5C5473]">Department</p>
                  <p className="text-sm text-[#18132B] mt-1">{existingBooking.department}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#5C5473]">Expected attendees</p>
                  <p className="text-sm text-[#18132B] tabular-nums mt-1">{existingBooking.attendeeCount}</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[#5C5473]">Reserved by</p>
                <p className="text-sm text-[#18132B] mt-1">
                  {existingBooking.bookedByName}{' '}
                  <span className="text-[#5C5473]">
                    · {existingBooking.requesterType === 'staff' ? 'Staff' : 'Student'}
                  </span>
                </p>
              </div>
              {existingBooking.phoneVerified && (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 pt-2 border-t border-[#F1EDF8]">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Confirmed after phone call verification
                </div>
              )}
              {existingBooking.notes && (
                <div>
                  <p className="text-xs font-medium text-[#5C5473]">Notes</p>
                  <p className="text-sm text-[#5C5473] mt-1 leading-relaxed">{existingBooking.notes}</p>
                </div>
              )}
            </div>
          ) : !user ? (
            <div className="border border-[#E7E2F2] rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18132B]">Sign in to reserve this room</h3>
                <p className="text-sm text-[#5C5473] mt-1 leading-relaxed">
                  ClassSlots requires Student or Staff registration and phone call verification before confirming any
                  reservation for {classroom.code}.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 transition-colors cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          ) : needsRegistration ? (
            <div className="border border-violet-200 bg-violet-50/60 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#18132B]">Complete Student or Staff registration</h3>
                <p className="text-sm text-[#5C5473] mt-1 leading-relaxed">
                  Add your Roll Number or Employee ID and mobile phone number so we can verify your booking by phone call
                  before confirmation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRegistration();
                }}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 transition-colors cursor-pointer"
              >
                Open registration form
              </button>
            </div>
          ) : step === 'verify_call' && normalizedDraft && profile ? (
            <form id="verify-call-form" onSubmit={handleVerifyAndBook} className="space-y-4">
              <div className="p-4 rounded-xl border border-[#E7E2F2] bg-white space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#5C5473]">Booking summary</p>
                    <p className="text-sm font-semibold text-[#18132B] mt-0.5">{normalizedDraft.title}</p>
                    <p className="text-xs text-[#5C5473] mt-0.5">
                      {normalizedDraft.department} · {normalizedDraft.attendeeCount} attendees
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('details');
                      setCallError(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:text-violet-900 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-violet-200 bg-violet-50/50 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#18132B]">
                  <PhoneCall className="w-4 h-4 text-violet-700" />
                  Verify via phone call before confirming
                </div>
                <p className="text-xs text-[#5C5473] leading-relaxed">
                  Registered phone:{' '}
                  <span className="font-mono font-medium text-[#18132B]">
                    {maskPhoneNumber(profile.phoneNumber)}
                  </span>
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={calling || resendCooldown > 0}
                    onClick={handleRequestCall}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {calling
                      ? 'Initiating call...'
                      : challenge
                        ? resendCooldown > 0
                          ? `Resend call (${resendCooldown}s)`
                          : 'Call again'
                        : 'Place verification call'}
                  </button>
                  <a
                    href={`tel:${CAMPUS_DESK_PHONE}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-violet-800 bg-white border border-violet-200 rounded-lg hover:bg-violet-50 transition-colors"
                  >
                    Call campus desk
                  </a>
                </div>
              </div>

              {challenge && (
                <div className="p-4 rounded-xl border border-[#E7E2F2] bg-[#FAF9FD] space-y-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    Call challenge created for {challenge.maskedPhone}
                  </div>
                  <p className="text-xs text-[#5C5473] leading-relaxed">
                    Reference <span className="font-mono text-[#18132B]">{challenge.challengeId}</span>. Expires in 5
                    minutes.
                  </p>
                  {challenge.previewCode && (
                    <div className="p-3 rounded-lg bg-white border border-violet-200 text-xs text-[#5C5473] space-y-1">
                      <p>
                        Preview mode note: live voice dialing requires connecting a phone provider (such as Twilio).
                        Use this server-generated 6-digit call code to test verification:
                      </p>
                      <p className="font-mono text-base font-bold tracking-[0.2em] text-violet-800 tabular-nums">
                        {challenge.previewCode}
                      </p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="call-otp" className="block text-sm font-medium text-[#18132B] mb-1.5">
                      Enter 6-digit call verification code
                    </label>
                    <input
                      id="call-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full h-11 px-3 text-center text-lg font-mono tracking-[0.25em] tabular-nums bg-white border border-[#D8D0EC] rounded-lg text-[#18132B] focus:outline-none focus:ring-2 focus:ring-violet-600"
                    />
                  </div>
                </div>
              )}

              {callError && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                  {callError}
                </div>
              )}
            </form>
          ) : (
            <form id="booking-form" onSubmit={handleStepOneSubmit} className="space-y-4" noValidate>
              {submitError && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
                  {submitError}
                </div>
              )}

              <div>
                <label htmlFor="booking-title" className="block text-sm font-medium text-[#18132B] mb-1.5">
                  Session title
                </label>
                <input
                  id="booking-title"
                  type="text"
                  maxLength={FIELD_LIMITS.bookingTitleMax}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. CS201 Data Structures Lecture"
                  className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-[#18132B] placeholder:text-[#968EAF] focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                    errors.title ? 'border-red-400' : 'border-[#D8D0EC]'
                  }`}
                />
                {errors.title && <p className="mt-1 text-xs text-red-700">{errors.title}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="booking-dept" className="block text-sm font-medium text-[#18132B] mb-1.5">
                    Department
                  </label>
                  <select
                    id="booking-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-[#18132B] focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                      errors.department ? 'border-red-400' : 'border-[#D8D0EC]'
                    }`}
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                  {errors.department && <p className="mt-1 text-xs text-red-700">{errors.department}</p>}
                </div>

                <div>
                  <label htmlFor="booking-attendees" className="block text-sm font-medium text-[#18132B] mb-1.5">
                    Attendees
                  </label>
                  <input
                    id="booking-attendees"
                    type="number"
                    min={1}
                    max={classroom.capacity}
                    value={attendeeCount}
                    onChange={(e) => setAttendeeCount(e.target.value)}
                    className={`w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border rounded-lg text-[#18132B] focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                      errors.attendeeCount ? 'border-red-400' : 'border-[#D8D0EC]'
                    }`}
                  />
                  {errors.attendeeCount && <p className="mt-1 text-xs text-red-700">{errors.attendeeCount}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="booking-notes" className="block text-sm font-medium text-[#18132B] mb-1.5">
                  Notes or equipment setup <span className="font-normal text-[#5C5473]">(optional)</span>
                </label>
                <textarea
                  id="booking-notes"
                  rows={3}
                  maxLength={FIELD_LIMITS.bookingNotesMax}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional AV setup or accessibility requests..."
                  className={`w-full px-3 py-2 text-sm bg-white border rounded-lg text-[#18132B] placeholder:text-[#968EAF] focus:outline-none focus:ring-2 focus:ring-violet-600 resize-none ${
                    errors.notes ? 'border-red-400' : 'border-[#D8D0EC]'
                  }`}
                />
                <div className="mt-1 flex items-center justify-between text-xs text-[#5C5473]">
                  <span>
                    {errors.notes ? <span className="text-red-700">{errors.notes}</span> : 'Sanitized & validated server-side'}
                  </span>
                  <span className="tabular-nums">
                    {notes.length}/{FIELD_LIMITS.bookingNotesMax}
                  </span>
                </div>
              </div>

              {existingBooking && canEdit && (
                <div className="pt-4 border-t border-[#E7E2F2]">
                  {!confirmCancel ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="inline-flex items-center gap-2 text-sm font-medium text-red-700 hover:text-red-800 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Cancel reservation and release slot
                    </button>
                  ) : (
                    <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 space-y-3">
                      <p className="text-xs text-red-900 leading-relaxed">
                        Release {classroom.code} on {formatReadableDate(date)} ({slot.label})? Other users will be able to
                        book this hour immediately.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleConfirmDelete}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 rounded-md hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                        >
                          {submitting ? 'Releasing...' : 'Yes, release slot'}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmCancel(false)}
                          className="px-3 py-1.5 text-xs font-medium text-[#18132B] bg-white border border-[#D8D0EC] rounded-md hover:bg-violet-50 cursor-pointer"
                        >
                          Keep booking
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </form>
          )}
        </div>

        {!readOnlyOther && user && !needsRegistration && (
          <div className="px-6 py-4 border-t border-[#E7E2F2] bg-[#FAF9FD] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#18132B] bg-white border border-[#D8D0EC] rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
            >
              Close
            </button>
            {step === 'verify_call' ? (
              <button
                type="submit"
                form="verify-call-form"
                disabled={verifying || !challenge || otpCode.length !== 6}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {verifying ? 'Confirming...' : 'Verify & confirm booking'}
              </button>
            ) : (
              <button
                type="submit"
                form="booking-form"
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Checking...'
                  : existingBooking
                    ? 'Save changes'
                    : 'Continue to call verification'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
