import { useId, type ReactNode } from 'react';

export interface ProfileFormValues {
  full_name: string;
  university: string;
  graduation_year: string;
  major: string;
  location: string;
  gpa: string;
}

export const EMPTY_PROFILE: ProfileFormValues = {
  full_name: '',
  university: '',
  graduation_year: '',
  major: '',
  location: '',
  gpa: '',
};

/** Body of POST /api/profile/complete. Blank optional fields are left out. */
export function profilePayload(values: ProfileFormValues) {
  return {
    full_name: values.full_name.trim(),
    university: values.university.trim() || undefined,
    graduation_year: values.graduation_year ? Number(values.graduation_year) : undefined,
    major: values.major.trim() || undefined,
    location: values.location.trim() || undefined,
    gpa: values.gpa ? Number(values.gpa) : undefined,
  };
}

interface ProfileFieldsProps {
  values: ProfileFormValues;
  onChange: (values: ProfileFormValues) => void;
}

export function ProfileFields({ values, onChange }: ProfileFieldsProps) {
  const uid = useId();
  const bind = (key: keyof ProfileFormValues) => ({
    id: `${uid}-${key}`,
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...values, [key]: e.target.value }),
    className: 'cs-input',
  });
  const field = (key: keyof ProfileFormValues, label: string, input: ReactNode) => (
    <div>
      <label htmlFor={`${uid}-${key}`} className="cs-label">
        {label}
      </label>
      {input}
    </div>
  );

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {field('full_name', 'Full name (required)', <input {...bind('full_name')} type="text" autoComplete="name" maxLength={120} required />)}
      {field('university', 'University', <input {...bind('university')} type="text" maxLength={200} />)}
      {field('major', 'Major', <input {...bind('major')} type="text" maxLength={200} />)}
      {field(
        'graduation_year',
        'Graduation year',
        <input {...bind('graduation_year')} type="number" min={1950} max={new Date().getFullYear() + 10} />
      )}
      {field('location', 'Location', <input {...bind('location')} type="text" maxLength={200} />)}
      {field('gpa', 'GPA', <input {...bind('gpa')} type="number" step="0.01" min={0} max={10} />)}
    </div>
  );
}
