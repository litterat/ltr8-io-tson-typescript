/**
 * UTS #39 §4's `skeleton()` and the scope of names it is applied over: two names are confusable
 * exactly when their skeletons are equal.
 *
 * **It is a relation, not a property of one name**, which is what keeps it apart from
 * `restriction-level.ts`'s per-name levels: a skeleton says nothing about a lone name, so it
 * refuses no mixed-script name an author wrote on its own. It fires only when two names in one
 * scope collide.
 *
 * The confusables map a skeleton reads is a Unicode version's, so each function here takes it: a
 * caller reaches them through a `Unicode` of `version.ts`, which holds the map of its version.
 */

/**
 * `skeleton(text)` per UTS #39 §4 under `mapping`: NFD, each code point replaced by its mapping,
 * NFD again. The value means nothing in itself and is not for display.
 */
export function skeletonBy(mapping: ReadonlyMap<number, string>, text: string): string {
  const decomposed = text.normalize('NFD');
  let mapped = '';
  for (const character of decomposed) {
    // Iterating a string yields whole code points, so `codePointAt(0)` is always defined; the
    // fallback keeps this total rather than asserting.
    const codePoint = character.codePointAt(0);
    mapped += (codePoint === undefined ? undefined : mapping.get(codePoint)) ?? character;
  }
  return mapped.normalize('NFD');
}

/** Two names a reader cannot tell apart, in the order they occurred. */
export interface ConfusableCollision {
  /** The name that appeared first: what a report names the second as reading alike with. */
  readonly first: string;
  /** The name that appeared second: the one a report is made at. */
  readonly second: string;
}

/**
 * One naming scope filled a name at a time, for a reader that meets the names as it goes.
 *
 * `add` answers the earlier name the new one reads alike with, or `undefined`. A name equal to
 * one already added collides with nothing: a repeat is a duplicate, which is another rule's to
 * report.
 */
export interface ConfusableScope {
  readonly add: (name: string) => ConfusableCollision | undefined;
}

/** An empty {@link ConfusableScope} judging by `skeleton`. */
export function confusableScopeBy(skeleton: (text: string) => string): ConfusableScope {
  const bySkeleton = new Map<string, string>();
  return {
    add(name: string): ConfusableCollision | undefined {
      const key = skeleton(name);
      const previous = bySkeleton.get(key);
      if (previous === undefined) {
        bySkeleton.set(key, name);
        return undefined;
      }
      return previous === name ? undefined : { first: previous, second: name };
    },
  };
}

/**
 * The first pair of `names` sharing a skeleton, or `undefined` when every name is distinguishable
 * from every other: the earlier name first, and a name equal to an earlier one colliding with
 * nothing, as {@link ConfusableScope.add}.
 */
export function firstCollisionBy(
  skeleton: (text: string) => string,
  names: Iterable<string>,
): ConfusableCollision | undefined {
  const scope = confusableScopeBy(skeleton);
  for (const name of names) {
    const collision = scope.add(name);
    if (collision !== undefined) return collision;
  }
  return undefined;
}
