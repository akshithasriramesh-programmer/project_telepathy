import { Building2, Clock, Users } from 'lucide-react';
import { useState } from 'react';
import {
  buildSlotKey,
  formatReadableDate,
  type Booking,
  type Classroom,
  type TimeSlot,
} from '../../shared/types.ts';

interface ClassroomDirectoryProps {
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  bookingsByKey: Map<string, Booking>;
  selectedDate: string;
  currentUid: string | null;
  onSelectSlot: (classroom: Classroom, slot: TimeSlot, booking: Booking | null) => void;
}

function RoomImage({ src, alt, code }: { src: string; alt: string; code: string }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="w-full h-full bg-[#F3F0FF] flex flex-col items-center justify-center text-violet-700 p-4">
        <Building2 className="w-7 h-7 mb-2 text-violet-400" />
        <span className="text-xs font-mono font-medium">{code}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
    />
  );
}

export function ClassroomDirectory({
  classrooms,
  timeSlots,
  bookingsByKey,
  selectedDate,
  currentUid,
  onSelectSlot,
}: ClassroomDirectoryProps) {
  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#161129] tracking-tight">Classroom Directory</h2>
          <p className="text-sm text-[#5D5478] mt-1">
            Browse campus learning spaces and tap any open hour to reserve for {formatReadableDate(selectedDate)}.
          </p>
        </div>
        <p className="text-xs font-mono tabular-nums text-[#5D5478]">
          {classrooms.length} spaces · {timeSlots.length} daily slots
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-stretch">
        {classrooms.map((room) => {
          const openSlots = timeSlots.filter(
            (slot) => !bookingsByKey.has(buildSlotKey(room.id, selectedDate, slot.id)),
          );
          const openCount = openSlots.length;

          return (
            <article
              key={room.id}
              className="group surface-card surface-card-hover rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F3F0FF] border-b border-[#E6E1F2]">
                <RoomImage src={room.imageUrl} alt={`${room.name} (${room.code})`} code={room.code} />
                <div
                  className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#161129]/65 via-[#161129]/20 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-white/95">
                  <span className="font-mono font-semibold tracking-wide">{room.code}</span>
                  <span>
                    {room.building} <span aria-hidden="true">·</span> {room.floor}
                  </span>
                </div>
              </div>

              <div className="p-5 sm:p-6 flex-1 flex flex-col">
                <h3 className="text-lg font-semibold text-[#161129] leading-snug">{room.name}</h3>
                <p className="text-sm text-[#5D5478] mt-2 leading-relaxed line-clamp-2">{room.description}</p>

                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5D5478]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="w-3.5 h-3.5 text-violet-600" />
                    {room.capacity} seats
                  </span>
                  <span aria-hidden="true" className="text-[#D8D0EC]">
                    ·
                  </span>
                  <span>{room.roomType}</span>
                  <span aria-hidden="true" className="text-[#D8D0EC]">
                    ·
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                      openCount === 0
                        ? 'text-red-700'
                        : openCount <= 3
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {openCount} open
                  </span>
                </div>

                <p className="mt-3 pt-3 border-t border-[#EFEBF8] text-xs text-[#5D5478] leading-relaxed">
                  {room.equipment.join(' · ')}
                </p>

                <div className="mt-auto pt-4">
                  <div className="pt-4 border-t border-[#EFEBF8]">
                    <p className="text-xs font-semibold text-[#161129] mb-2.5">Quick slot picker</p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {timeSlots.map((slot) => {
                        const booking = bookingsByKey.get(buildSlotKey(room.id, selectedDate, slot.id)) ?? null;
                        const isMine = Boolean(booking && currentUid && booking.bookedByUid === currentUid);

                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => onSelectSlot(room, slot, booking)}
                            title={
                              booking
                                ? `${slot.label}: ${booking.title}${isMine ? ' (Your booking)' : ''}`
                                : `Reserve ${room.code} for ${slot.label}`
                            }
                            className={`py-2 text-xs font-mono tabular-nums font-medium rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 ${
                              !booking
                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800 hover:bg-emerald-100 hover:border-emerald-400'
                                : isMine
                                  ? 'bg-[#F3F0FF] border-violet-300 text-violet-900 hover:bg-violet-100'
                                  : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200'
                            }`}
                          >
                            {slot.start}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
