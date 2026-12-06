---
description: "Qingkuai TypeScript support: the Meta component contract, generics on Meta, defaults narrowing, slot/event inference, and runtime utility types (ComponentInstance, ComponentProps, ...)."
keywords: ["typescript", "Meta", "generic", "utility types", "ComponentInstance", "类型"]
---

# TypeScript Support

Qingkuai provides full TypeScript support with zero tsconfig intrusion. The reserved type name `Meta` declares a component's contract; utility types from the runtime package describe components from outside.

## Syntax

| Utility type | Meaning |
|---|---|
| `ComponentInstance<C>` | Component instance type; includes every exported member (e.g. `child.exportedValue`) |
| `ComponentProps<C>` | Extracts the `props` contract of `Meta` — for wrapper/HOC components |
| `ComponentRefs<C>` | Extracts the `refs` contract — reference-attribute types |
| `ComponentSlots<C>` | Extracts the slots a component accepts plus their passed-context types |
| `ComponentContexts<C>` | Extracts the `contexts` contract — for runtime contexts operations |
| `ComponentExports<C>` | Extracts the exported-members type mounted on the instance |
| `DeclareComponent<{...}>` | Declares a contract manually (wrapper components, type-level stubs) producing the same type compiled components carry |
| `DeclareSlot<Ctx>` | Declares the context type of a single slot |
| `DeclareSlots<{...}>` | Declares a whole slots contract (slot name → context object type); optional slots use `?` |
| `BoundLifecycleFunc` | Type of built-in lifecycle methods (instance-bound, no instance argument) |
| `BoundEffectFunc` / `BoundWatchFunc` | Types of built-in watcher/side-effect methods for external-module parameters |
| `BoundSetContextFunc<C>` / `BoundSetContextGetterFunc<C>` | Bound forms of built-in `setContext`/`setContextGetter`; generic over a component contract type |

## Rules

1. `Meta` members — `props`, `refs`, `contexts`, `slots` — are all optional; undeclared members become empty object types. The language service wraps `props` and `contexts` in `Readonly` (writes are illegal); `refs` stays writable.
2. Declare `Meta` as `interface Meta {...}`, `type Meta = {...}`, or in JS via JSDoc `@typedef {Object} Meta` with `@property` lines. Importing it from an external file is supported (`import type { Meta } from "./types"`, aliased imports allowed).
3. Component files cannot export types; shared contracts (incl. `Meta`) live in external `.ts` files.
4. `Meta` is the only place generic parameters may be declared in a component file (`interface Meta<T extends string | number>`); the language server infers `T` from component attributes, and explicit arguments constrain them: `<Inner<number> !list={[1, 2, 3]} />`. An imported `Meta` cannot carry generics — import a generic contract type and wrap it: `type Meta<T extends string> = GenericMeta<T>`.
5. `defaults({ props: {...}, refs: {...}, contexts: {...} })` accepts only the properties declared as optional in each `Meta` member; keys in `props` and `refs` that are given defaults narrow to non-optional (required) afterward.
6. Slot context types are inferred automatically from the `slot` tag; inferred slots are optional in the parent-facing type (omitting a slot renders the outlet's default content). Once `Meta.slots` is declared (`{ [name]: (context: { ... }) => void }`), each declaration must be a function type that takes a single parameter of an object type — no-parameter, multi-parameter, rest-parameter and non-object declarations report 3006. The component's public slot contract uses the declared type directly (including `?` requiredness), same-named outlets must satisfy the declaration, and attribute-name completion on outlet tags offers the declared context properties. The declared name set is closed: an undeclared outlet reports 3007, a required declared slot without an outlet reports 3008 (optional slots may omit the outlet), and an index signature keeps the set open. Slot contexts cannot declare a `name` property (3009; `name` is reserved for the slot name). Only when `slots` is not declared at all are names inferred from outlets and kept optional. Use the `DeclareSlot` / `DeclareSlots` utility types to simplify the declaration.
7. Event inference: any function-typed property in the `props` member is an event candidate; typing `@` on a component tag completes exactly those names. `@` and `!` are interchangeable before component attribute names — `@` marks callability semantically.

## Examples

Component contract with generics, inferred from attributes:

```qk
<!-- Inner.qk -->
<lang-ts>
    interface Meta<T extends string | number> {
        props: {
            list: T[]
        }
    }
</lang-ts>
```

```qk
<!-- Outer.qk: T inferred as string -->
<lang-ts>
    import Inner from "./Inner.qk"
</lang-ts>

<Inner !list={["a", "b", "c"]} />

<!-- Explicit generic argument -->
<Inner<number> !list={[1, 2, 3]} />
```

Instance and contract extraction (plain ts):

```ts
import type { ComponentInstance, ComponentProps } from "qingkuai"

import Child from "./Child.qk"

let child: ComponentInstance<typeof Child> | null = null
type ChildProps = ComponentProps<typeof Child>
```

Manual contract declaration (plain ts):

```ts
import type { DeclareComponent } from "qingkuai"

type Dialog = DeclareComponent<{
    props: { title: string }
    exports: { open: () => void }
}>
```

## See also

- [Member Exports](docs://components/exports.md)
- [Component Attributes](docs://components/attributes.md)
- [Component Contexts](docs://components/contexts.md)
