import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ArrowRight, Briefcase, GraduationCap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildSlotKey,
  getTodayDateString,
  type AccountType,
  type Booking,
  type Classroom,
  type SecurityEventType,
  type TimeSlot,
  type UserProfile,
} from '../shared/types.ts';
import { AdminRoomsView } from './components/AdminRoomsView.tsx';
import { BookingDrawer } from './components/BookingDrawer.tsx';
import { ClassroomDirectory } from './components/ClassroomDirectory.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Header, type NavTab } from './components/Header.tsx';
import { MyBookingsView } from './components/MyBookingsView.tsx';
import { RegistrationPortal } from './components/RegistrationPortal.tsx';
import { ScheduleMatrix } from './components/ScheduleMatrix.tsx';
import { fetchClassroomCatalog } from './lib/api.ts';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase.ts';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const HERO_IMAGE_PATH = '/src/assets/images/classroom_hall_a101_1798609786547.jpg';

function makeEventId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 18);
  return `evt_${Date.now()}_${rand}`;
}

function ClassSlotsApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('schedule');
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [preferredAccountType, setPreferredAccountType] = useState<AccountType>('student');
  const pendingSignInTypeRef = useRef<AccountType | null>(null);

  const [catalogClassrooms, setCatalogClassrooms] = useState<Classroom[]>([]);
  const [firestoreClassrooms, setFirestoreClassrooms] = useState<Classroom[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [bookings, setBookings] = useState<Booking[]>([]);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [selectedBuilding, setSelectedBuilding] = useState<string>('All');
  const [minCapacity, setMinCapacity] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRoom, setDrawerRoom] = useState<Classroom | null>(null);
  const [drawerSlot, setDrawerSlot] = useState<TimeSlot | null>(null);
  const [drawerBooking, setDrawerBooking] = useState<Booking | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const isAdmin = Boolean(user && user.email === ADMIN_EMAIL && user.emailVerified);
  const uid = user?.uid ?? null;

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  // Preserve silent audit logging for key account and reservation events
  const logAuditEvent = async (
    eventType: SecurityEventType,
    summary: string,
    resourceRef: string,
    overrideAccountType?: AccountType,
    overrideName?: string,
  ) => {
    if (!user || !user.emailVerified) return;
    const eventId = makeEventId();
    try {
      await setDoc(doc(db, 'securityEvents', eventId), {
        id: eventId,
        userId: user.uid,
        userName: (overrideName || profile?.displayName || user.displayName || 'Campus User').slice(0, 80),
        accountType: overrideAccountType || profile?.accountType || 'student',
        eventType,
        summary: summary.slice(0, 180),
        resourceRef: resourceRef.slice(0, 128),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit record
    }
  };

  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    fetchClassroomCatalog()
      .then((res) => {
        if (!active) return;
        setCatalogClassrooms(res.classrooms);
        setTimeSlots(res.timeSlots);
        setCatalogError(null);
      })
      .catch((err) => {
        if (!active) return;
        setCatalogError(err instanceof Error ? err.message : 'Unable to reach backend server.');
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setProfile(null);
        setRegistrationOpen(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!uid) return;
    let timer = window.setTimeout(() => {
      void signOut(auth).then(() => {
        showToast('Signed out after 15 minutes of inactivity.');
      });
    }, IDLE_TIMEOUT_MS);

    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void signOut(auth).then(() => {
          showToast('Signed out after 15 minutes of inactivity.');
        });
      }, IDLE_TIMEOUT_MS);
    };

    const events = ['pointerdown', 'keydown', 'scroll'];
    for (const ev of events) {
      window.addEventListener(ev, reset, { passive: true });
    }
    return () => {
      window.clearTimeout(timer);
      for (const ev of events) {
        window.removeEventListener(ev, reset);
      }
    };
  }, [uid]);

  useEffect(() => {
    if (!authReady || !uid) {
      setProfile(null);
      return;
    }
    const userRef = doc(db, 'users', uid);
    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          if (!data.registrationComplete && pendingSignInTypeRef.current) {
            setPreferredAccountType(pendingSignInTypeRef.current);
            setRegistrationOpen(true);
            pendingSignInTypeRef.current = null;
          }
        } else {
          setProfile(null);
          if (pendingSignInTypeRef.current) {
            setPreferredAccountType(pendingSignInTypeRef.current);
            pendingSignInTypeRef.current = null;
          }
          setRegistrationOpen(true);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      },
    );
    return unsubscribe;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) {
      setFirestoreClassrooms([]);
      return;
    }
    const q = isAdmin
      ? query(collection(db, 'classrooms'), limit(100))
      : query(collection(db, 'classrooms'), where('isActive', '==', true), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => d.data() as Classroom);
        setFirestoreClassrooms(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'classrooms');
      },
    );
    return unsubscribe;
  }, [authReady, uid, isAdmin]);

  useEffect(() => {
    if (!authReady || !uid) {
      setBookings([]);
      return;
    }
    const q = query(
      collection(db, 'bookings'),
      where('status', '==', 'confirmed'),
      limit(200),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => d.data() as Booking);
        setBookings(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      },
    );
    return unsubscribe;
  }, [authReady, uid]);

  const allClassrooms = useMemo(() => {
    const map = new Map<string, Classroom>();
    for (const room of catalogClassrooms) {
      map.set(room.id, room);
    }
    for (const room of firestoreClassrooms) {
      if (room.isActive) {
        map.set(room.id, room);
      } else {
        map.delete(room.id);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [catalogClassrooms, firestoreClassrooms]);

  const buildings = useMemo(
    () => Array.from(new Set(allClassrooms.map((r) => r.building))).sort(),
    [allClassrooms],
  );

  const filteredClassrooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allClassrooms.filter((room) => {
      if (selectedBuilding !== 'All' && room.building !== selectedBuilding) return false;
      if (minCapacity > 0 && room.capacity < minCapacity) return false;
      if (
        q &&
        !room.name.toLowerCase().includes(q) &&
        !room.code.toLowerCase().includes(q) &&
        !room.building.toLowerCase().includes(q) &&
        !room.roomType.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allClassrooms, selectedBuilding, minCapacity, searchQuery]);

  const classroomsById = useMemo(
    () => new Map(allClassrooms.map((room) => [room.id, room])),
    [allClassrooms],
  );
  const timeSlotsById = useMemo(
    () => new Map(timeSlots.map((slot) => [slot.id, slot])),
    [timeSlots],
  );

  const bookingsByKey = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) {
      map.set(buildSlotKey(b.classroomId, b.date, b.slotId), b);
    }
    return map;
  }, [bookings]);

  const myBookings = useMemo(
    () => (uid ? bookings.filter((b) => b.bookedByUid === uid) : []),
    [bookings, uid],
  );

  const totalSlotsForDate = allClassrooms.length * timeSlots.length;
  const bookedTodayCount = useMemo(
    () =>
      bookings.filter(
        (b) => b.date === selectedDate && classroomsById.has(b.classroomId) && timeSlotsById.has(b.slotId),
      ).length,
    [bookings, selectedDate, classroomsById, timeSlotsById],
  );
  const openTodayCount = Math.max(0, totalSlotsForDate - bookedTodayCount);

  const handleSignIn = async (accountType?: AccountType) => {
    setAuthError(null);
    if (accountType) {
      setPreferredAccountType(accountType);
      pendingSignInTypeRef.current = accountType;
    }
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to ClassSlots.');
    } catch (err) {
      pendingSignInTypeRef.current = null;
      const message = err instanceof Error ? err.message : 'Sign-in was cancelled.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(message);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setActiveTab('schedule');
      showToast('Signed out.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  };

  const handleSaveProfile = async (data: {
    accountType: AccountType;
    displayName: string;
    campusId: string;
    department: string;
    academicYearOrTitle: string;
    phoneNumber: string;
  }) => {
    if (!user || !user.email) throw new Error('Please sign in first.');
    const userRef = doc(db, 'users', user.uid);
    const isUpdate = Boolean(profile);
    try {
      if (isUpdate) {
        await updateDoc(userRef, {
          displayName: data.displayName,
          department: data.department,
          accountType: data.accountType,
          campusId: data.campusId,
          academicYearOrTitle: data.academicYearOrTitle,
          phoneNumber: data.phoneNumber,
          registrationComplete: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: data.displayName,
          email: user.email.slice(0, 120),
          department: data.department,
          role: 'member',
          accountType: data.accountType,
          campusId: data.campusId,
          academicYearOrTitle: data.academicYearOrTitle,
          phoneNumber: data.phoneNumber,
          registrationComplete: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await logAuditEvent(
        isUpdate ? 'profile_updated' : 'registration_completed',
        `${data.accountType === 'staff' ? 'Staff' : 'Student'} profile saved (${data.campusId})`,
        `users/${user.uid}`,
        data.accountType,
        data.displayName,
      );
      showToast(`${data.accountType === 'staff' ? 'Staff' : 'Student'} registration saved.`);
    } catch (error) {
      handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `users/${user.uid}`);
    }
  };

  const handleSlotClick = (classroom: Classroom, slot: TimeSlot, booking: Booking | null) => {
    setDrawerRoom(classroom);
    setDrawerSlot(slot);
    setDrawerBooking(booking);
    setDrawerOpen(true);
  };

  const handleCreateBooking = async (data: {
    classroomId: string;
    date: string;
    slotId: string;
    title: string;
    department: string;
    attendeeCount: number;
    notes: string;
    verificationRef: string;
  }) => {
    if (!user || !profile) throw new Error('Please complete registration first.');
    const slotKey = buildSlotKey(data.classroomId, data.date, data.slotId);
    try {
      await setDoc(doc(db, 'bookings', slotKey), {
        id: slotKey,
        classroomId: data.classroomId,
        date: data.date,
        slotId: data.slotId,
        bookedByUid: user.uid,
        bookedByName: profile.displayName.slice(0, 80),
        requesterType: profile.accountType,
        title: data.title,
        department: data.department,
        attendeeCount: data.attendeeCount,
        notes: data.notes,
        phoneVerified: true,
        verificationRef: data.verificationRef.slice(0, 32),
        status: 'confirmed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent('call_verified', `Phone call verified (${data.verificationRef})`, slotKey);
      await logAuditEvent(
        'booking_created',
        `Confirmed ${data.title} (${data.classroomId} on ${data.date})`,
        slotKey,
      );
      showToast('Booking verified and confirmed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `bookings/${slotKey}`);
    }
  };

  const handleUpdateBooking = async (
    bookingId: string,
    data: {
      title: string;
      department: string;
      attendeeCount: number;
      notes: string;
    },
  ) => {
    try {
      await updateDoc(doc(db, 'bookings', bookingId), {
        title: data.title,
        department: data.department,
        attendeeCount: data.attendeeCount,
        notes: data.notes,
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent('booking_updated', `Updated booking ${data.title}`, bookingId);
      showToast('Reservation updated.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    try {
      await deleteDoc(doc(db, 'bookings', bookingId));
      await logAuditEvent('booking_cancelled', `Cancelled booking and released slot`, bookingId);
      showToast('Reservation cancelled and slot released.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bookings/${bookingId}`);
    }
  };

  const handleSyncSampleRooms = async () => {
    try {
      const batch = writeBatch(db);
      for (const room of catalogClassrooms) {
        batch.set(doc(db, 'classrooms', room.id), {
          id: room.id,
          code: room.code,
          name: room.name,
          building: room.building,
          floor: room.floor,
          capacity: room.capacity,
          roomType: room.roomType,
          equipment: room.equipment,
          description: room.description,
          imageUrl: room.imageUrl,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Sample rooms synced.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'classrooms');
    }
  };

  const handleAddClassroom = async (room: Omit<Classroom, 'isActive'>) => {
    try {
      await setDoc(doc(db, 'classrooms', room.id), {
        ...room,
        isActive: true,
        updatedAt: serverTimestamp(),
      });
      showToast(`Added ${room.code}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classrooms/${room.id}`);
    }
  };

  const handleToggleRoomActive = async (room: Classroom) => {
    try {
      await updateDoc(doc(db, 'classrooms', room.id), {
        isActive: !room.isActive,
        updatedAt: serverTimestamp(),
      });
      showToast(`${room.code} updated.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${room.id}`);
    }
  };

  const handleEditFromList = (booking: Booking) => {
    const room = classroomsById.get(booking.classroomId) ?? null;
    const slot = timeSlotsById.get(booking.slotId) ?? null;
    if (!room || !slot) return;
    setSelectedDate(booking.date);
    handleSlotClick(room, slot, booking);
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        isAdmin={isAdmin}
        onSignIn={() => void handleSignIn()}
        onSignOut={handleSignOut}
        authLoading={authLoading}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="space-y-5">
          {/* Architectural 2-column split hero */}
          <div className="grid grid-cols-1 lg:grid-cols-12 surface-card rounded-2xl overflow-hidden items-stretch">
            <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center bg-gradient-to-br from-white via-white to-[#F5F2FF]">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#161129] leading-[1.14] [text-wrap:balance]">
                Reserve the right classroom for every hour.
              </h1>
              <p className="text-sm sm:text-base text-[#5D5478] mt-3.5 max-w-xl leading-relaxed">
                Check live room openings across campus buildings, register as a student or staff member, and lock in
                your time slot with quick phone verification.
              </p>

              <div className="mt-7">
                {!user ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => void handleSignIn('student')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-violet-800 rounded-xl hover:bg-violet-900 shadow-xs disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <GraduationCap className="w-4 h-4" />
                      Student Registration
                    </button>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => void handleSignIn('staff')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-indigo-900 bg-white border border-indigo-200 rounded-xl hover:bg-indigo-50 hover:border-indigo-300 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Briefcase className="w-4 h-4 text-indigo-700" />
                      Staff Registration
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('classrooms')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-violet-800 rounded-xl hover:bg-violet-900 shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Explore classrooms
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegistrationOpen(true)}
                      className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium text-violet-900 bg-[#F3F0FF] border border-violet-200 rounded-xl hover:bg-violet-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {profile?.registrationComplete ? 'Update profile' : 'Complete registration'}
                    </button>
                  </div>
                )}

                {user && (
                  <p className="mt-4 text-xs text-[#5D5478]">
                    Signed in as{' '}
                    <span className="font-semibold text-[#161129]">
                      {profile?.displayName || user.displayName || user.email}
                    </span>
                    {profile?.registrationComplete && (
                      <>
                        <span className="mx-1.5 text-[#D8D0EC]" aria-hidden="true">
                          ·
                        </span>
                        <span className="capitalize text-violet-800 font-medium">{profile.accountType}</span>
                        <span className="mx-1.5 text-[#D8D0EC]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[#161129]">{profile.campusId}</span>
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-gradient-to-br from-violet-900 to-indigo-950 overflow-hidden border-t lg:border-t-0 lg:border-l border-[#E6E1F2]">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="ClassSlots sunlit modern lecture hall"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover lg:absolute lg:inset-0"
                />
              ) : null}
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#161129]/80 via-[#2E1065]/30 to-[#2E1065]/15"
                aria-hidden="true"
              />
              <div className="absolute bottom-5 left-6 right-6 text-white">
                <p className="text-xs font-mono text-violet-200">Campus Schedule · 08:00 – 18:00</p>
                <p className="text-base font-semibold mt-1 leading-snug">
                  Smart halls, computing labs, studios, and conference suites — ready to reserve.
                </p>
              </div>
            </div>
          </div>

          {/* Full-width 4-column KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 surface-card rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#E6E1F2]">
            <div className="px-6 py-5">
              <p className="text-xs font-medium text-[#5D5478]">Total classrooms</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#161129] mt-1">
                {allClassrooms.length}
              </p>
            </div>
            <div className="px-6 py-5 border-l border-[#E6E1F2] lg:border-l-0">
              <p className="text-xs font-medium text-[#5D5478]">Open slots on date</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {openTodayCount}
              </p>
            </div>
            <div className="px-6 py-5">
              <p className="text-xs font-medium text-[#5D5478]">Booked slots on date</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#161129] mt-1">
                {bookedTodayCount}
              </p>
            </div>
            <div className="px-6 py-5 border-l border-[#E6E1F2] lg:border-l-0">
              <p className="text-xs font-medium text-[#5D5478]">Your active bookings</p>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-violet-800 mt-1">
                {user ? myBookings.length : '—'}
              </p>
            </div>
          </div>
        </div>

        {(authError || catalogError) && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {authError || catalogError}
          </div>
        )}

        {activeTab === 'schedule' && (
          <ScheduleMatrix
            classrooms={filteredClassrooms}
            timeSlots={timeSlots}
            bookingsByKey={bookingsByKey}
            selectedDate={selectedDate}
            onDateChange={setSelectedDate}
            selectedBuilding={selectedBuilding}
            onBuildingChange={setSelectedBuilding}
            buildings={buildings}
            minCapacity={minCapacity}
            onMinCapacityChange={setMinCapacity}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            currentUid={uid}
            onSlotClick={handleSlotClick}
            loading={catalogLoading}
          />
        )}

        {activeTab === 'classrooms' && (
          <ClassroomDirectory
            classrooms={allClassrooms}
            timeSlots={timeSlots}
            bookingsByKey={bookingsByKey}
            selectedDate={selectedDate}
            currentUid={uid}
            onSelectSlot={handleSlotClick}
          />
        )}

        {activeTab === 'bookings' && (
          <MyBookingsView
            user={user}
            profile={profile}
            onSignIn={() => void handleSignIn()}
            onOpenRegistration={() => setRegistrationOpen(true)}
            bookings={myBookings}
            classroomsById={classroomsById}
            timeSlotsById={timeSlotsById}
            onEditBooking={handleEditFromList}
            onDeleteBooking={handleDeleteBooking}
            onExploreSchedule={() => setActiveTab('schedule')}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminRoomsView
            catalogClassrooms={catalogClassrooms}
            firestoreClassrooms={firestoreClassrooms}
            onSyncSampleRooms={handleSyncSampleRooms}
            onAddClassroom={handleAddClassroom}
            onToggleRoomActive={handleToggleRoomActive}
          />
        )}
      </main>

      <footer className="bg-white border-t border-[#E6E1F2] mt-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5D5478]">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-sm text-[#161129]">ClassSlots</span>
            <span aria-hidden="true" className="text-[#D8D0EC]">
              ·
            </span>
            <span>Smart Classroom Availability and Booking</span>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="hover:text-violet-800 transition-colors cursor-pointer"
            >
              Schedule
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('classrooms')}
              className="hover:text-violet-800 transition-colors cursor-pointer"
            >
              Classrooms
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className="hover:text-violet-800 transition-colors cursor-pointer"
            >
              My Bookings
            </button>
          </div>
        </div>
      </footer>

      {user && (
        <RegistrationPortal
          open={registrationOpen}
          onClose={() => setRegistrationOpen(false)}
          onSignOut={handleSignOut}
          user={user}
          existingProfile={profile}
          initialAccountType={preferredAccountType}
          requireCompletion={!profile?.registrationComplete}
          onSaveProfile={handleSaveProfile}
        />
      )}

      <BookingDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        classroom={drawerRoom}
        slot={drawerSlot}
        date={selectedDate}
        existingBooking={drawerBooking}
        user={user}
        profile={profile}
        isAdmin={isAdmin}
        onSignIn={() => void handleSignIn()}
        onOpenRegistration={() => setRegistrationOpen(true)}
        onCreateBooking={handleCreateBooking}
        onUpdateBooking={handleUpdateBooking}
        onDeleteBooking={handleDeleteBooking}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-sm font-medium text-white bg-[#161129] rounded-xl shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClassSlotsApp />
    </ErrorBoundary>
  );
}
