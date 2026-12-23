---
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.css"
  - "**/*.html"
---

# Front End Rules

These rules add to [General Rules](general.md) for web interfaces. Sections 1–8 hold for any stack, section 9 names the default stack and says how to do it in React, and sections 10–15 say how TypeScript is written. TypeScript without a user interface follows only sections 10–15.

## 1. Role of the front end

- The front end shows data and collects input. Business rules and calculations belong to the back end; the front end shows their result.
- Checks in the browser only help the user sooner. The back end always decides, and its error is shown even when the browser check passed.
- Lists and limits the back end already has come from the API, not from a second copy. One exception: a limit may be copied into the feature's `settings.ts` when checking it early keeps needless or harmful requests away from the back end, such as a 1 GB upload. The back end always enforces the same limit itself.
- Values only the front end needs, such as a search delay or the number of skeleton cards, are named in the feature's `settings.ts`.
- If the API is down, say so. Never replace it silently with local logic or made-up data.

## 2. Structure of a feature

- A page, its components, API calls, queries, types, styles and tests live in the feature's folder. Pages are visible at its root.
- A shared component knows nothing about any feature. It becomes shared when a second feature needs it.
- Imports inside a feature are relative; imports that leave it use the `@/` alias.
- Data flows one way: **API module → query hook → page → components**. Components do not build URLs or call `fetch`.

## 3. Components

- A page loads data and arranges the screen. The components under it get data through props and report events back. A component calls a query hook itself only for data it loads on demand, such as suggestions in a field or the content of a dialog.
- Split a component when it has separate jobs, or when its state concerns only a part of it. Length alone is a hint, not a reason.
- Logic without markup goes to a plain function; logic with state goes to a hook named after what it does.
- Markup reads like the screen: no calculations or long conditions inside it. Name them above.
- Several boolean props that switch the look or behaviour mean there are two components, or one prop with named variants.

## 4. State

Keep each piece of state in one place, chosen in this order:

1. **Nowhere:** calculate it from what you already have.
2. **URL:** what the user may want to share, bookmark or return to with Back, such as search, filters, sorting, page and tab.
3. **Server cache:** everything that came from the API. Never copy it into local state, except as the starting values of a form.
4. **Local state:** what concerns one component, such as an open menu.
5. **Shared context:** only what many distant components need, such as the current user.

- After a write, refresh everything that shows the changed data.
- A background refresh never overwrites what the user is typing.

## 5. Every screen has all its states

- **Loading:** a placeholder shaped like the final layout, so nothing jumps.
- **Error:** what went wrong and a way to try again. A failed background refresh keeps the data already shown.
- **Empty:** why it is empty and what to do next. "Nothing yet" and "no results for this filter" are different messages.
- **Saving:** the control shows progress and cannot be used twice.
- **Conflict:** when the data changed elsewhere, say so and offer to reload.

## 6. Forms

- Every field has a visible label. A placeholder is not a label.
- Check a field when the user leaves it, not while they type. Once an error is shown, remove it as soon as the value is correct.
- An error appears next to its field. After a failed submit, focus moves to the first wrong field.
- Never lose what the user typed: not after a failed save, not after an error.
- Ask for confirmation only before something that cannot be undone, and name what will be lost. Prefer undo where it is possible.
- A button says what it does: "Delete item", not "OK".

## 7. Accessibility and layout

- Use the right HTML element: a button does something, a link goes somewhere. Add ARIA only when no element fits.
- Everything works with the keyboard, and focus is always visible. A dialog takes the focus, keeps it, and gives it back when closed.
- `Escape` closes only the top layer.
- Colour is never the only carrier of meaning, and text contrast meets WCAG AA.
- The layout works from 375 px up without horizontal scrolling. Touch targets are at least 44 × 44 px.
- Respect `prefers-reduced-motion`.

## 8. Styles and tests

- Colours, spacing, type, radii and motion come only from design tokens. No raw values in component styles.
- Styles belong to their component. No global selectors that reach into another one.
- Test what the user sees and does: find elements by role and label, not by class or internal state.
- Component tests cover logic and states; end-to-end tests cover the main paths, on a phone width too.
- Look at a visual change in the browser, wide and narrow, before calling it done.

## 9. Stack and React

- **An application** uses React, Vite and TypeScript. **A small page** without forms and without data from an API uses Vite and plain TypeScript, with no framework.
- An existing project keeps its stack.
- **Server data:** TanStack Query. Pages use named hooks (`useSeries`), never `useQuery` with a literal key. All query keys are in one shared file: a deliberate exception to feature folders, because a write in one feature refreshes data of another.
- **API client:** one, which throws a typed error for every failed response, because TanStack Query expects it. The screen reads the error from the query or mutation and does not need its own `try` / `catch`.
- **Forms:** React Hook Form once a form has more than a few fields.
- **Styles:** CSS Modules and custom properties.
- **`useEffect` only synchronizes with something outside React,** such as a browser API or a timer, and cleans up after itself. Not for calculating state, reacting to a click or loading data.
- **`useMemo` and `useCallback`** only for a measured problem or when a stable reference is required.
- **List keys** are stable identifiers, never the index.
- **One exported component per file.** Small helpers used only by it may stay in that file.
- **Tests:** Vitest with Testing Library, and Playwright.

## 10. TypeScript: formatting

- The opening brace stays on the same line. Braces are required even for a single statement.
- Semicolons and single quotes; double quotes in JSX attributes.
- Prettier formats the code. It keeps blank lines but does not add them, so those follow General Rules.

## 11. TypeScript: names

- `camelCase` for variables, functions and hooks; `PascalCase` for types and components.
- `UPPER_SNAKE_CASE` only for constants with a fixed value at the top of a file: `SVG_NAMESPACE`.
- A file is named after its main export: `ItemCard.tsx`, `formatCredits.ts`.
- Booleans read as a question or a state: `isOpen`, `hasErrors`, `canEdit`.
- Named exports only. A default export only where a tool requires it.

## 12. TypeScript: functions

- A named function or component is a `function` declaration with a block body.
- Arrow functions are for callbacks and short functions passed along. An arrow without a block is fine when it is read at a glance: `items.map((item) => item.id)`.
- More than three parameters, or two of the same type that are easy to swap, become one object with named fields.
- React's own pairs are fine (`const [value, setValue] = useState('')`). Your own hook that returns more than one thing returns an object with named fields.
- `async` / `await` instead of `.then()` chains. No promise is left without handling its failure.

## 13. TypeScript: types

- `strict` is on. No `any`: use `unknown` for a value you do not know yet and check it.
- Data you do not control (storage, URL, files, another company's API) is checked once, where it enters. Responses of our own API are trusted and get their type in one place, the API client.
- Never use `!`, and avoid `as`: they silence the compiler. Narrow the type with a check instead. `as const` is fine, and so is the one `as` in the API client.
- `type` for all shapes; `interface` only where a library needs it to be extended.
- A union of texts instead of an `enum`: `type Status = 'owned' | 'ordered'`.
- States that exclude each other are a union with a shared field, not a set of optional fields:

```ts
type Upload =
  | { state: 'idle' }
  | { state: 'failed'; message: string }
  | { state: 'done'; url: string };
```

- Write the return type of exported functions when it is not obvious. Let the compiler infer local variables.

## 14. TypeScript: values

- `const` by default, `let` when the value really changes, never `var`.
- `===` always.
- `??` for a missing value. `||` also replaces `0` and an empty text, so do not use it for defaults.
- `undefined` for something missing in code; `null` only where the API or a library uses it.
- Do not change objects and arrays you received. Return a new one.
- Chained `map` / `filter` for transforming data; `for...of` for side effects or several steps per element. `reduce` only for simple sums.

## 15. TypeScript: enforced by tools

`tsconfig.json` turns on `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` and `noUncheckedIndexedAccess`.

`.prettierrc.json`:

```json
{ "singleQuote": true, "semi": true, "printWidth": 120 }
```

`.oxlintrc.json`:

```json
{
  "plugins": ["typescript", "react", "jsx-a11y"],
  "rules": {
    "curly": ["error", "all"],
    "eqeqeq": "error",
    "no-var": "error",
    "prefer-const": "error",
    "no-nested-ternary": "error",
    "no-else-return": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-non-null-assertion": "error",
    "react/rules-of-hooks": "error",
    "react/no-array-index-key": "error"
  }
}
```

Names, blank lines and the choice of types are checked in review.
