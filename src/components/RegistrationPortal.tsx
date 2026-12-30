import type { User } from 'firebase/auth';
import { Briefcase, GraduationCap, Lock, Phone, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  DEPARTMENTS,
  FIELD_LIMITS,
  STAFF_DESIGNATIONS,
  STUDENT_YEARS,
  type AccountType,
  type UserProfile,
} from '../../shared/types.ts';
import { validateRegistrationWithServer } from '../lib/api.ts';

interface RegistrationPortalProps {
  open: boolean;
  onClose?: () => void;
  onSignOut?: () => void;
  user: User;
  existingProfile: UserProfile | null;
  initialAccountType?: AccountType;
  requireCompletion?: boolean;
  onSaveProfile: (data: {
    accountType: AccountType;
    displayName: string;
    campusId: string;
    department: string;
    academicYearOrTitle: string;
    phoneNumber: string;
  }) => Promise<void>;
}

export function RegistrationPortal({
  open,
  onClose,
  onSignOut,
  user,
  existingProfile,
  initialAccountType = 'student',
  requireCompletion = false,
  onSaveProfile,
}: RegistrationPortalProps) {
  const [accountType, setAccountType] = useState<AccountType>(initialAccountType);
  const [displayName, setDisplayName] = useState('');
  const [campusId, setCampusId] = useState('');
  const [department, setDepartment] = useState<string>(DEPARTMENTS[0]);
  const [academicYearOrTitle, setAcademicYearOrTitle] = useState<string>(STUDENT_YEARS[0]);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    const type = existingProfile?.accountType ?? initialAccountType;
    setAccountType(type);
    setDisplayName(existingProfile?.displayName || user.displayName || '');
    setCampusId(existingProfile?.campusId || '');
    setDepartment(existingProfile?.department || DEPARTMENTS[0]);
    if (existingProfile?.academicYearOrTitle) {
      setAcademicYearOrTitle(existingProfile.academicYearOrTitle);
    } else {
      setAcademicYearOrTitle(type === 'staff' ? STAFF_DESIGNATIONS[0] : STUDENT_YEARS[0]);
    }
    setPhoneNumber(existingProfile?.phoneNumber || '');
  }, [open, existingProfile, initialAccountType, user.displayName]);

  const handleSwitchType = (nextType: AccountType) => {
    setAccountType(nextType);
    setErrors({});
    setSubmitError(null);
    setAcademicYearOrTitle(nextType === 'staff' ? STAFF_DESIGNATIONS[0] : STUDENT_YEARS[0]);
  };

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setSubmitError(null);
    setSaving(true);
    try {
      const validation = await validateRegistrationWithServer({
        accountType,
        displayName,
        campusId,
        department,
        academicYearOrTitle,
        phoneNumber,
      });

      if (!validation.valid || !validation.normalized) {
        setErrors(validation.errors || { form: 'Please review the registration fields.' });
        return;
      }

      await onSaveProfile(validation.normalized);
      onClose?.();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save registration.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="registration-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#18132B]/45 backdrop-blur-[2px]"
        onClick={!requireCompletion ? onClose : undefined}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl bg-white border border-[#E6E1F2] shadow-2xl rounded-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-5 border-b border-[#E6E1F2] bg-[#F8F7FC] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-violet-800 font-medium">ClassSlots Registration</p>
            <h2 id="registration-modal-title" className="text-xl font-bold text-[#161129] mt-0.5">
              {existingProfile?.registrationComplete
                ? 'Update campus profile'
                : 'Complete your student or staff account'}
            </h2>
            <p className="text-sm text-[#5D5478] mt-1">
              Signed in as <span className="font-medium text-[#161129]">{user.email}</span>
            </p>
          </div>
          {!requireCompletion && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close registration dialog"
              className="w-9 h-9 inline-flex items-center justify-center text-[#5C5473] hover:text-[#18132B] hover:bg-violet-50 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5" noValidate>
          <div
            className="grid grid-cols-2 gap-1.5 p-1 bg-violet-50 border border-violet-100 rounded-xl"
            role="tablist"
            aria-label="Select registration type"
          >
            <button
              type="button"
              role="tab"
              aria-selected={accountType === 'student'}
              onClick={() => handleSwitchType('student')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                accountType === 'student'
                  ? 'bg-white text-violet-800 shadow-xs border border-violet-200'
                  : 'text-[#5C5473] hover:text-[#18132B]'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              Student Registration
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={accountType === 'staff'}
              onClick={() => handleSwitchType('staff')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                accountType === 'staff'
                  ? 'bg-white text-indigo-800 shadow-xs border border-indigo-200'
                  : 'text-[#5C5473] hover:text-[#18132B]'
              }`}
            >
              <Briefcase className="w-4 h-4" />
              Staff Registration
            </button>
          </div>

          {submitError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="reg-name" className="block text-sm font-medium text-[#18132B] mb-1.5">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                maxLength={FIELD_LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={accountType === 'student' ? 'e.g. Maya Patel' : 'e.g. Dr. Arvind Rao'}
                className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-[#18132B] placeholder:text-[#968EAF] focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                  errors.displayName ? 'border-red-400' : 'border-[#D8D0EC]'
                }`}
              />
              {errors.displayName && <p className="mt-1 text-xs text-red-700">{errors.displayName}</p>}
            </div>

            <div>
              <label htmlFor="reg-campus-id" className="block text-sm font-medium text-[#18132B] mb-1.5">
                {accountType === 'student' ? 'Student Roll Number' : 'Staff Employee ID'}
              </label>
              <input
                id="reg-campus-id"
                type="text"
                maxLength={FIELD_LIMITS.campusIdMax}
                value={campusId}
                onChange={(e) => setCampusId(e.target.value)}
                placeholder={accountType === 'student' ? 'e.g. CS2026-041' : 'e.g. FAC-1042'}
                className={`w-full h-10 px-3 text-sm font-mono uppercase bg-white border rounded-lg text-[#18132B] placeholder:normal-case placeholder:text-[#968EAF] focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                  errors.campusId ? 'border-red-400' : 'border-[#D8D0EC]'
                }`}
              />
              {errors.campusId && <p className="mt-1 text-xs text-red-700">{errors.campusId}</p>}
            </div>

            <div>
              <label htmlFor="reg-year-title" className="block text-sm font-medium text-[#18132B] mb-1.5">
                {accountType === 'student' ? 'Academic Year' : 'Designation'}
              </label>
              <select
                id="reg-year-title"
                value={academicYearOrTitle}
                onChange={(e) => setAcademicYearOrTitle(e.target.value)}
                className={`w-full h-10 px-3 text-sm bg-white border rounded-lg text-[#18132B] focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                  errors.academicYearOrTitle ? 'border-red-400' : 'border-[#D8D0EC]'
                }`}
              >
                {(accountType === 'student' ? STUDENT_YEARS : STAFF_DESIGNATIONS).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {errors.academicYearOrTitle && (
                <p className="mt-1 text-xs text-red-700">{errors.academicYearOrTitle}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-dept" className="block text-sm font-medium text-[#18132B] mb-1.5">
                Department
              </label>
              <select
                id="reg-dept"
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
              <label htmlFor="reg-phone" className="block text-sm font-medium text-[#18132B] mb-1.5">
                Phone number <span className="font-normal text-[#5C5473]">(for call check)</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#8A80A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-phone"
                  type="tel"
                  maxLength={FIELD_LIMITS.phoneMax}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+1 555-0148"
                  className={`w-full h-10 pl-9 pr-3 text-sm font-mono tabular-nums bg-white border rounded-lg text-[#18132B] placeholder:text-[#968EAF] focus:outline-none focus:ring-2 focus:ring-violet-600 ${
                    errors.phoneNumber ? 'border-red-400' : 'border-[#D8D0EC]'
                  }`}
                />
              </div>
              {errors.phoneNumber && <p className="mt-1 text-xs text-red-700">{errors.phoneNumber}</p>}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF9FD] border border-[#E7E2F2] flex items-start gap-2.5 text-xs text-[#5C5473] leading-relaxed">
            <Lock className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" />
            <p>
              Your phone number and email are kept strictly inside your private account record. They are never shown to
              other users on the public classroom schedule.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E7E2F2]">
            {requireCompletion && onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                className="px-4 py-2 text-sm font-medium text-[#5C5473] bg-white border border-[#D8D0EC] rounded-lg hover:bg-violet-50 hover:text-[#18132B] transition-colors cursor-pointer"
              >
                Sign out
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-3">
              {!requireCompletion && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-[#18132B] bg-white border border-[#D8D0EC] rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
              className={`px-5 py-2.5 text-sm font-medium text-white rounded-lg disabled:opacity-60 transition-colors cursor-pointer ${
                accountType === 'staff' ? 'bg-indigo-700 hover:bg-indigo-800' : 'bg-violet-700 hover:bg-violet-800'
              }`}
            >
                {saving
                  ? 'Validating & saving...'
                  : accountType === 'staff'
                    ? 'Save Staff Profile'
                    : 'Save Student Profile'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
