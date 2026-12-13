let studentCatalogCacheVersion = 0;

/**
 * Returns the current monotonic cache version for shared student catalog and
 * published test metadata. Any curriculum, question, or test mutation bumps
 * this version so cached entries are invalidated immediately.
 */
export function getStudentCatalogCacheVersion(): number {
  return studentCatalogCacheVersion;
}

export function invalidateStudentCatalogCache(): void {
  studentCatalogCacheVersion += 1;
}
