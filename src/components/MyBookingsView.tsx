import type { User } from 'firebase/auth';
import { CalendarDays, Pencil, ShieldCheck, Trash2, UserCog } from 'lucide-react';
import { useState } from 'react';
import {
  formatReadableDate,
  maskPhoneNumber,
  type Booking,
  type Classroom,
  type TimeSlot,
  type UserProfile,
} from '../../shared/types.ts';

interface MyBookingsViewProps {
  user: User | null;
  profile: UserProfile | null;
  onSignIn: () => void;
  onOpenRegistration: () => void;
  bookings: Booking[];
  classroomsById: Map<string, Classroom>;
  timeSlotsById: Map<string, TimeSlot>;
  onEditBooking: (booking: Booking) => void;
  onDeleteBooking: (bookingId: string) => Promise<void>;
  onExploreSchedule: () => void;
}

export function MyBookingsView({
  user,
  profile,
  onSignIn,
  onOpenRegistration,
  bookings,
  classroomsById,
  timeSlotsById,
  onEditBooking,
  onDeleteBooking,
  onExploreSchedule,
}: MyBookingsViewProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  if (!user) {
    return (
      <section className="surface-card rounded-2xl p-12 text-center max-w-xl mx-auto my-6">
        <div className="w-12 h-12 rounded-2xl bg-[#F3F0FF] border border-violet-200 flex items-center justify-center mx-auto mb-4 text-violet-700">
          <CalendarDays className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#161129] tracking-tight">Sign in to manage your bookings</h2>
        <p className="text-sm text-[#5D5478] mt-2 mb-6 leading-relaxed max-w-md mx-auto">
          View confirmed classroom reservations, edit session details, and release rooms you no longer need.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-6 py-2.5 text-sm font-medium text-white bg-violet-800 rounded-xl hover:bg-violet-900 shadow-xs transition-colors cursor-pointer"
        >
          Sign in with Google
        </button>
      </section>
    );
  }

  const sortedBookings = [...bookings].sort((a, b) => {
    const cmpDate = a.date.localeCompare(b.date);
    if (cmpDate !== 0) return cmpDate;
    return a.slotId.localeCompare(b.slotId);
  });

  const handleConfirmDelete = async (bookingId: string) => {
    setDeleting(true);
    try {
      await onDeleteBooking(bookingId);
      setPendingDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="surface-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-[#161129] tracking-tight">My Bookings</h2>
          <p className="text-sm text-[#5D5478]">
            {profile?.registrationComplete ? (
              <>
                <span className="font-semibold text-[#161129]">{profile.displayName}</span>
                <span className="mx-2 text-[#D8D0EC]" aria-hidden="true">
                  ·
                </span>
                <span className="capitalize text-violet-800 font-medium">{profile.accountType}</span>
                <span className="mx-2 text-[#D8D0EC]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-xs text-[#161129]">{profile.campusId}</span>
                <span className="mx-2 text-[#D8D0EC]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-xs">{maskPhoneNumber(profile.phoneNumber)}</span>
              </>
            ) : (
              <span>Signed in as {user.displayName || user.email} · Registration incomplete</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenRegistration}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-violet-900 bg-[#F3F0FF] border border-violet-200 rounded-xl hover:bg-violet-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserCog className="w-4 h-4" />
            {profile?.registrationComplete ? 'Edit profile' : 'Complete registration'}
          </button>
          <button
            type="button"
            onClick={onExploreSchedule}
            className="px-4 py-2 text-sm font-medium text-white bg-violet-800 rounded-xl hover:bg-violet-900 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            Book another slot
          </button>
        </div>
      </div>

      {sortedBookings.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#F3F0FF] border border-violet-200 flex items-center justify-center mx-auto mb-4 text-violet-700">
            <CalendarDays className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-[#161129]">No active reservations</h3>
          <p className="text-sm text-[#5D5478] mt-1.5 mb-6 max-w-sm mx-auto">
            Pick any open hour on the live schedule matrix or classroom directory to reserve your first room.
          </p>
          <button
            type="button"
            onClick={onExploreSchedule}
            className="px-5 py-2.5 text-sm font-medium text-white bg-violet-800 rounded-xl hover:bg-violet-900 shadow-xs transition-colors cursor-pointer"
          >
            Browse schedule
          </button>
        </div>
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="bg-[#F8F7FC] border-b border-[#E6E1F2] text-xs font-semibold text-[#5D5478]">
                  <th className="py-3.5 px-5">Date &amp; Time</th>
                  <th className="py-3.5 px-4">Classroom</th>
                  <th className="py-3.5 px-4">Session</th>
                  <th className="py-3.5 px-4">Confirmation</th>
                  <th className="py-3.5 px-4 text-right">Attendees</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E1F2] text-sm">
                {sortedBookings.map((booking) => {
                  const room = classroomsById.get(booking.classroomId);
                  const slot = timeSlotsById.get(booking.slotId);
                  const isConfirming = pendingDeleteId === booking.id;

                  return (
                    <tr key={booking.id} className="hover:bg-[#FAF9FE] transition-colors">
                      <td className="py-4 px-5 align-top">
                        <div className="font-semibold text-[#161129] whitespace-nowrap">
                          {formatReadableDate(booking.date)}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#5D5478] mt-0.5">
                          {slot?.label ?? booking.slotId}
                        </div>
                      </td>
                      <td className="py-4 px-4 align-top">
                        <div className="font-medium text-[#161129]">{room?.name ?? booking.classroomId}</div>
                        <div className="text-xs font-mono text-violet-800 mt-0.5">
                          {room ? `${room.code} · ${room.building}` : booking.classroomId}
                        </div>
                      </td>
                      <td className="py-4 px-4 align-top">
                        <div className="font-medium text-[#161129]">{booking.title}</div>
                        <div className="text-xs text-[#5D5478] mt-0.5">
                          {booking.department}
                          {booking.notes ? ` · ${booking.notes}` : ''}
                        </div>
                      </td>
                      <td className="py-4 px-4 align-top">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          {booking.phoneVerified ? 'Call verified' : 'Confirmed'}
                        </div>
                        {booking.verificationRef && (
                          <div className="text-xs font-mono text-[#5D5478] mt-0.5">{booking.verificationRef}</div>
                        )}
                      </td>
                      <td className="py-4 px-4 align-top text-right font-mono tabular-nums text-[#161129]">
                        {booking.attendeeCount}
                      </td>
                      <td className="py-4 px-5 align-top text-right">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => handleConfirmDelete(booking.id)}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                            >
                              {deleting ? 'Cancelling...' : 'Confirm cancel'}
                            </button>
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => setPendingDeleteId(null)}
                              className="px-3 py-1.5 text-xs font-medium text-[#161129] bg-white border border-[#D8D0EC] rounded-lg hover:bg-[#F3F0FF] cursor-pointer whitespace-nowrap"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onEditBooking(booking)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#161129] bg-white border border-[#D8D0EC] rounded-lg hover:bg-[#F3F0FF] hover:border-violet-300 cursor-pointer whitespace-nowrap transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5 text-violet-700" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(booking.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer whitespace-nowrap transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
