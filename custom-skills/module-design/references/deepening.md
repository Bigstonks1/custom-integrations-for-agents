# Deepening

Use this file to merge a group of shallow modules into one deep module. It uses the words in [`../SKILL.md`](../SKILL.md).

## 1. Sort each dependency into a kind

The kind tells you where the seam goes and how the tests cross it.

| Kind | Examples | What to do |
|---|---|---|
| **In-process** | Pure computation, in-memory state. No I/O. | Merge the modules. Test through the new interface. No adapter. |
| **Local stand-in** | PGLite for Postgres, an in-memory file system. | Merge the modules if the stand-in exists. Run the stand-in in the test suite. The seam stays inside the module. |
| **Remote, ours** | Our own services across a network (internal HTTP, gRPC, queues). | Put a port (an interface) at the seam. The deep module keeps the logic. Production uses a network adapter. Tests use an in-memory adapter. |
| **Remote, not ours** | Third-party services (Stripe, Twilio). | The deep module takes the service as an injected port. Tests use a fake adapter. Take the fake's behavior from the service's docs, types or a recorded response, not from a guess. |

## 2. Keep the seams honest

- Add a port only when you can name two adapters, usually production and test. One adapter is only indirection.
- A deep module can have internal seams for its own tests. Do not put an internal seam in the interface only because a test uses it.

## 3. Replace the tests, do not add layers

1. Write new tests at the interface of the deep module. The interface is the test surface.
2. Assert on results that a caller can see, not on internal state.
3. Delete the old tests on the shallow modules. They test code that is now internal.
4. If a test must change when only the implementation changes, it tests past the interface. Move it to the interface or delete it.

See the `test-rules` skill for the test layout and for when a mock is allowed.

## Source

Matt Pocock, `codebase-design/DEEPENING.md` (github.com/mattpocock/skills at commit `0cf239c`, MIT). Rewritten in our own words.
