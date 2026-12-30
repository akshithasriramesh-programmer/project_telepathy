import { Database, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  FIELD_LIMITS,
  FIELD_PATTERNS,
  type Classroom,
  type RoomType,
} from '../../shared/types.ts';

interface AdminRoomsViewProps {
  catalogClassrooms: Classroom[];
  firestoreClassrooms: Classroom[];
  onSyncSampleRooms: () => Promise<void>;
  onAddClassroom: (room: Omit<Classroom, 'isActive'>) => Promise<void>;
  onToggleRoomActive: (room: Classroom) => Promise<void>;
}

const ROOM_TYPES: RoomType[] = [
  'Lecture Hall',
  'Computer Lab',
  'Design Studio',
  'Seminar Room',
  'Hardware Lab',
];

export function AdminRoomsView({
  catalogClassrooms,
  firestoreClassrooms,
  onSyncSampleRooms,
  onAddClassroom,
  onToggleRoomActive,
}: AdminRoomsViewProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('Floor 1');
  const [capacity, setCapacity] = useState('30');
  const [roomType, setRoomType] = useState<RoomType>('Seminar Room');
  const [equipmentInput, setEquipmentInput] = useState('Projector, Whiteboard, Wi-Fi');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      await onSyncSampleRooms();
      setSyncMessage(`Synced ${catalogClassrooms.length} sample classrooms to Firestore.`);
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Unable to sync sample rooms.');
    } finally {
      setSyncing(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    const trimmedBuilding = building.trim();
    const trimmedFloor = floor.trim();
    const trimmedDesc = description.trim();
    const numericCap = Math.floor(Number(capacity));

    const slug = trimmedCode
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const id = `room-${slug}`;

    if (!trimmedCode || !slug || !FIELD_PATTERNS.id.test(id)) {
      setFormError('Enter a valid room code using letters and numbers (for example, E-204).');
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > FIELD_LIMITS.roomNameMax) {
      setFormError('Room name must be between 2 and 80 characters.');
      return;
    }
    if (trimmedBuilding.length < 2 || trimmedBuilding.length > FIELD_LIMITS.buildingMax) {
      setFormError('Building name must be between 2 and 60 characters.');
      return;
    }
    if (!Number.isFinite(numericCap) || numericCap < 1 || numericCap > FIELD_LIMITS.maxCapacity) {
      setFormError('Capacity must be between 1 and 500 seats.');
      return;
    }
    if (trimmedDesc.length < 5 || trimmedDesc.length > FIELD_LIMITS.roomDescriptionMax) {
      setFormError('Enter a short room description (5–280 characters).');
      return;
    }

    const equipment = equipmentInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, FIELD_LIMITS.equipmentMaxItems);

    setSaving(true);
    try {
      await onAddClassroom({
        id,
        code: trimmedCode,
        name: trimmedName,
        building: trimmedBuilding,
        floor: trimmedFloor || 'Floor 1',
        capacity: numericCap,
        roomType,
        equipment,
        description: trimmedDesc,
        imageUrl: '',
      });
      setCode('');
      setName('');
      setBuilding('');
      setDescription('');
      setSyncMessage(`Added classroom ${trimmedCode} to Firestore.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add classroom.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#161129] tracking-tight">Manage Rooms</h2>
          <p className="text-sm text-[#5D5478] mt-1">
            Administrator console for syncing sample rooms and maintaining the active campus directory.
          </p>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={handleSync}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-violet-800 rounded-xl hover:bg-violet-900 shadow-xs disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Database className="w-4 h-4" />
          {syncing ? 'Syncing...' : 'Sync sample rooms'}
        </button>
      </div>

      {syncMessage && (
        <div className="px-4 py-3 text-sm bg-[#F3F0FF] border border-violet-200 text-violet-900 rounded-xl">
          {syncMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 surface-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-[#18132B] mb-4 flex items-center gap-2">
            <Plus className="w-4 h-4 text-violet-600" />
            Add a classroom
          </h3>

          <form onSubmit={handleCreate} className="space-y-4">
            {formError && (
              <div className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-lg">{formError}</div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#18132B] mb-1">Room code</label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={FIELD_LIMITS.roomCodeMax}
                  placeholder="E-204"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18132B] mb-1">Capacity</label>
                <input
                  type="number"
                  min={1}
                  max={FIELD_LIMITS.maxCapacity}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18132B] mb-1">Room name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={FIELD_LIMITS.roomNameMax}
                placeholder="Data Science Studio"
                className="w-full h-9 px-3 text-sm bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#18132B] mb-1">Building</label>
                <input
                  type="text"
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  maxLength={FIELD_LIMITS.buildingMax}
                  placeholder="North Wing"
                  className="w-full h-9 px-3 text-sm bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#18132B] mb-1">Floor</label>
                <input
                  type="text"
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  maxLength={FIELD_LIMITS.floorMax}
                  placeholder="Floor 2"
                  className="w-full h-9 px-3 text-sm bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18132B] mb-1">Room type</label>
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value as RoomType)}
                className="w-full h-9 px-3 text-sm bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
              >
                {ROOM_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18132B] mb-1">Equipment (comma-separated)</label>
              <input
                type="text"
                value={equipmentInput}
                onChange={(e) => setEquipmentInput(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18132B] mb-1">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={FIELD_LIMITS.roomDescriptionMax}
                placeholder="Brief overview of layout and typical classes..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#D8D0EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 text-sm font-medium text-white bg-[#18132B] rounded-lg hover:bg-violet-950 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving room...' : 'Add classroom'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 surface-card rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6E1F2] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#161129]">Campus Classroom Records</h3>
            <span className="text-xs font-mono tabular-nums text-[#5D5478]">
              {firestoreClassrooms.length} synced
            </span>
          </div>

          {firestoreClassrooms.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#5C5473]">
              No rooms synced to Firestore yet. Click &ldquo;Sync sample rooms to Firestore&rdquo; to populate the
              database from your Express backend catalog.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-[#FAF9FD] border-b border-[#E7E2F2] text-xs font-semibold text-[#5C5473]">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">Building</th>
                    <th className="py-2.5 px-4 text-right">Seats</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E2F2]">
                  {firestoreClassrooms.map((room) => (
                    <tr key={room.id}>
                      <td className="py-3 px-4 font-mono text-xs text-violet-700">{room.code}</td>
                      <td className="py-3 px-4 font-medium text-[#18132B]">{room.name}</td>
                      <td className="py-3 px-4 text-[#5C5473]">{room.building}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#18132B]">{room.capacity}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onToggleRoomActive(room)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                            room.isActive
                              ? 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                              : 'text-slate-600 bg-slate-100 border-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          {room.isActive ? 'Active' : 'Hidden'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
