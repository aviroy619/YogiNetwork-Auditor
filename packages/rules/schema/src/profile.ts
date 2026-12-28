export type SchemaValueKind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'url'
  | 'date'
  | 'dateTime'
  | 'entity'
  | 'array';

export interface SchemaTypeProfile {
  /** Properties required for the supported rich-result profile (not ranking). */
  required?: readonly string[];
  /** Optional improvements. Missing values are heuristic only and never ranking claims. */
  recommended?: readonly string[];
  /** Expected value kinds per property. */
  propertyTypes?: Readonly<Record<string, readonly SchemaValueKind[]>>;
}

export interface SchemaValidationProfile {
  id: string;
  version: string;
  description?: string;
  types: Readonly<Record<string, SchemaTypeProfile>>;
  /** Schema.org types accepted as valid but outside the validated profile. */
  knownTypes?: readonly string[];
}

export type SchemaProfilePatch = Partial<Pick<SchemaValidationProfile, 'id' | 'version' | 'description'>> & {
  types?: Readonly<Record<string, SchemaTypeProfile>>;
  knownTypes?: readonly string[];
};

/** Merges a patch into a base profile so teams can extend validation safely. */
export function extendSchemaProfile(
  base: SchemaValidationProfile,
  patch: SchemaProfilePatch = {},
): SchemaValidationProfile {
  return {
    id: patch.id ?? base.id,
    version: patch.version ?? base.version,
    description: patch.description ?? base.description,
    types: { ...base.types, ...(patch.types ?? {}) },
    knownTypes: [...new Set([...(base.knownTypes ?? []), ...(patch.knownTypes ?? [])])],
  };
}

export interface MatchedType {
  name: string;
  profile: SchemaTypeProfile;
}

/** Case-insensitive lookup of a type inside the profile. */
export function findTypeProfile(
  profile: SchemaValidationProfile,
  type: string,
): MatchedType | undefined {
  const normalized = type.trim().toLowerCase();
  for (const [name, value] of Object.entries(profile.types)) {
    if (name.toLowerCase() === normalized) {
      return { name, profile: value };
    }
  }
  return undefined;
}

export function isKnownType(profile: SchemaValidationProfile, type: string): boolean {
  const normalized = type.trim().toLowerCase();
  if (findTypeProfile(profile, type) !== undefined) {
    return true;
  }
  return (profile.knownTypes ?? []).some((known) => known.toLowerCase() === normalized);
}
