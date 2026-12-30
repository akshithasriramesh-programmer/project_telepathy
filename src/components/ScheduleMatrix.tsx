import { Calendar, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import {
  buildSlotKey,
  formatReadableDate,
  getTodayDateString,
  type Booking,
  type Classroom,
  type TimeSlot,
} from '../../shared/types.ts';

interface ScheduleMatrixProps {
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  bookingsByKey: Map<string, Booking>;
  selectedDate: string;
  onDateChange: (date: string) => void;
  selectedBuilding: string;
  onBuildingChange: (building: string) => void;
  buildings: string[];
  minCapacity: number;
  onMinCapacityChange: (cap: number) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  currentUid: string | null;
  onSlotClick: (classroom: Classroom, slot: TimeSlot, booking: Booking | null) => void;
  loading: boolean;
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function ScheduleMatrix({
  classrooms,
  timeSlots,
  bookingsByKey,
  selectedDate,
  onDateChange,
  selectedBuilding,
  onBuildingChange,
  buildings,
  minCapacity,
  onMinCapacityChange,
  searchQuery,
  onSearchChange,
  currentUid,
  onSlotClick,
  loading,
}: ScheduleMatrixProps) {
  const capacityOptions = [0, 20, 30, 40, 100];
  const isToday = selectedDate === getTodayDateString();

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#161129] tracking-tight">Live Availability Matrix</h2>
          <p className="text-sm text-[#5D5478] mt-1">
            Click any open hour to reserve a room for {formatReadableDate(selectedDate)}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#5D5478]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-xs bg-emerald-50 border border-emerald-300" aria-hidden="true" />
            Open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-xs bg-violet-100 border border-violet-400" aria-hidden="true" />
            Yours
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-xs bg-slate-100 border border-slate-300" aria-hidden="true" />
            Booked
          </span>
        </div>
      </div>

      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-[#D8D0EC] rounded-xl bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => onDateChange(shiftDate(selectedDate, -1))}
                aria-label="Previous day"
                className="w-10 h-10 inline-flex items-center justify-center text-[#5D5478] hover:bg-[#F3F0FF] hover:text-violet-800 border-r border-[#E6E1F2] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <label className="relative flex items-center px-3 h-10 gap-2 cursor-pointer">
                <Calendar className="w-4 h-4 text-violet-700 shrink-0" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) onDateChange(e.target.value);
                  }}
                  aria-label="Select schedule date"
                  className="text-sm font-mono tabular-nums font-medium text-[#161129] bg-transparent focus:outline-none cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => onDateChange(shiftDate(selectedDate, 1))}
                aria-label="Next day"
                className="w-10 h-10 inline-flex items-center justify-center text-[#5D5478] hover:bg-[#F3F0FF] hover:text-violet-800 border-l border-[#E6E1F2] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {!isToday && (
              <button
                type="button"
                onClick={() => onDateChange(getTodayDateString())}
                className="h-10 px-3.5 text-xs font-medium text-violet-800 bg-[#F3F0FF] border border-violet-200 rounded-xl hover:bg-violet-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                Today
              </button>
            )}

            <div className="relative flex-1 sm:flex-initial min-w-[210px]">
              <Search className="w-4 h-4 text-[#8A80A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search room, code, or wing..."
                className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-[#D8D0EC] rounded-xl text-[#161129] placeholder:text-[#968EAF] focus:outline-none focus:ring-2 focus:ring-violet-700 focus:border-violet-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedBuilding}
              onChange={(e) => onBuildingChange(e.target.value)}
              aria-label="Filter by building"
              className="h-10 px-3.5 text-sm bg-white border border-[#D8D0EC] rounded-xl text-[#161129] focus:outline-none focus:ring-2 focus:ring-violet-700"
            >
              <option value="All">All buildings</option>
              {buildings.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <div
              className="inline-flex items-center p-1 bg-[#F3F0FF] border border-violet-100 rounded-xl"
              role="group"
              aria-label="Minimum seating capacity"
            >
              {capacityOptions.map((cap) => {
                const active = minCapacity === cap;
                return (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => onMinCapacityChange(cap)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-violet-900 shadow-xs'
                        : 'text-[#5D5478] hover:text-[#161129]'
                    }`}
                  >
                    {cap === 0 ? 'Any size' : `${cap}+`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-left">
            <thead>
              <tr className="bg-[#F8F7FC] border-b border-[#E6E1F2]">
                <th className="sticky left-0 z-10 bg-[#F8F7FC] py-3.5 px-5 text-xs font-semibold text-[#5D5478] w-64 border-r border-[#E6E1F2]">
                  Classroom
                </th>
                {timeSlots.map((slot) => (
                  <th
                    key={slot.id}
                    className="py-3.5 px-2 text-center text-xs font-mono tabular-nums font-medium text-[#5D5478] border-r border-[#EFEBF8] last:border-r-0"
                  >
                    {slot.start}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E1F2]">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="h-[68px]">
                    <td className="px-5 py-3.5 border-r border-[#E6E1F2]">
                      <div className="h-4 w-36 bg-[#F3F0FF] rounded mb-2 animate-pulse" />
                      <div className="h-3 w-48 bg-[#F3F0FF] rounded animate-pulse" />
                    </td>
                    {timeSlots.map((slot) => (
                      <td key={slot.id} className="p-2 border-r border-[#EFEBF8] last:border-r-0">
                        <div className="h-11 rounded-lg bg-[#F3F0FF] animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : classrooms.length === 0 ? (
                <tr>
                  <td colSpan={timeSlots.length + 1} className="py-14 px-6 text-center">
                    <p className="text-sm font-semibold text-[#161129]">No classrooms match these filters</p>
                    <p className="text-xs text-[#5D5478] mt-1">
                      Adjust the building, capacity filter, or search term to view available spaces.
                    </p>
                  </td>
                </tr>
              ) : (
                classrooms.map((room) => (
                  <tr key={room.id} className="hover:bg-[#FAF9FE] transition-colors">
                    <td className="sticky left-0 z-10 bg-white py-3.5 px-5 border-r border-[#E6E1F2] align-middle">
                      <div className="text-sm font-semibold text-[#161129] leading-snug">{room.name}</div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-[#5D5478] whitespace-nowrap">
                        <span className="font-mono tabular-nums font-medium text-violet-800">{room.code}</span>
                        <span aria-hidden="true" className="text-[#D8D0EC]">
                          ·
                        </span>
                        <span>{room.building}</span>
                        <span aria-hidden="true" className="text-[#D8D0EC]">
                          ·
                        </span>
                        <span className="tabular-nums">{room.capacity} seats</span>
                      </div>
                    </td>
                    {timeSlots.map((slot) => {
                      const key = buildSlotKey(room.id, selectedDate, slot.id);
                      const booking = bookingsByKey.get(key) ?? null;
                      const isMine = Boolean(booking && currentUid && booking.bookedByUid === currentUid);

                      if (!booking) {
                        return (
                          <td key={slot.id} className="p-2 border-r border-[#EFEBF8] last:border-r-0 align-middle">
                            <button
                              type="button"
                              onClick={() => onSlotClick(room, slot, null)}
                              title={`Book ${room.code} from ${slot.label}`}
                              className="w-full h-11 rounded-lg border border-emerald-200/90 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 hover:border-emerald-400 hover:-translate-y-[1px] text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700"
                            >
                              Open
                            </button>
                          </td>
                        );
                      }

                      if (isMine) {
                        return (
                          <td key={slot.id} className="p-2 border-r border-[#EFEBF8] last:border-r-0 align-middle">
                            <button
                              type="button"
                              onClick={() => onSlotClick(room, slot, booking)}
                              title={`Your booking: ${booking.title}`}
                              className="w-full h-11 px-1 rounded-lg border border-violet-300 bg-[#F3F0FF] text-violet-900 hover:bg-violet-100 hover:border-violet-500 text-xs font-semibold transition-all cursor-pointer truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700"
                            >
                              Yours
                            </button>
                          </td>
                        );
                      }

                      return (
                        <td key={slot.id} className="p-2 border-r border-[#EFEBF8] last:border-r-0 align-middle">
                          <button
                            type="button"
                            onClick={() => onSlotClick(room, slot, booking)}
                            title={`Booked: ${booking.title} (${booking.department})`}
                            className="w-full h-11 px-1 rounded-lg border border-slate-200 bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 text-xs font-medium transition-colors cursor-pointer truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700"
                          >
                            Booked
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#F8F7FC] border-t border-[#E6E1F2] flex items-center justify-between text-xs text-[#5D5478]">
          <span>
            Showing <span className="font-semibold text-[#161129] tabular-nums">{classrooms.length}</span> classrooms
          </span>
          <span className="font-mono tabular-nums">{timeSlots.length} hourly blocks · 08:00–18:00</span>
        </div>
      </div>
    </section>
  );
}
