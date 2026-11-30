# Stream Visualiser

**[Open the animation](https://fontysvenlo.github.io/animations/streams/)** · Goes with: Java, MOOC part 10: streams · [All animations](../README.md)

A stream as a conveyor belt. The list is on the left, each operation is a machine on the belt, and the terminal operation is at the end. Stepping through `Main.java`, you see:

1. **Building the belt:** `stream()` and each intermediate operation add a machine, but nothing moves. Only the terminal operation starts the belt.
2. **One element at a time:** the terminal operation pulls the elements from the list. Each element goes through every machine before the next one leaves the list:
   - `filter` passes an element on, or drops it into its bin;
   - `map` and `mapToInt` replace it by a new value (a solid colour);
   - the terminal operation collects, counts, averages, reduces or prints it. Each element it got stays there, with what it did with it, e.g. `4 + 8 = 12` for `reduce`.
3. **`sorted` holds them back:** it keeps every element in its tray. Only once the list is empty does it sort them and pass them on.

The list doesn't change: what's left of it stays in its box, and a second stream over the same list starts with all its elements again.

There are three scenarios:
- *filter, map and collect*: numbers;
- *Statistics*, the example of MOOC 10.1: `mapToInt`, `count` and `average`;
- *Presidents*, from the lesson's Presidents project: `sorted`, `forEach` and `reduce`.

The Elements tab has a row per element and a column per machine. Read from top to bottom, its numbers show the order in which things happened. **Step into the lambdas** shows each lambda call, and the `President` getters it calls. Without it, each machine an element visits is one step.

## Links

The address bar holds the scenario and the step: `?scenario=basics&step=8`, plus `&detail=0` without stepping into the lambdas. For example:
- [the terminal operation starts the belt](https://fontysvenlo.github.io/animations/streams/?scenario=basics&step=5&detail=0);
- [70 is in the new list before 2 leaves the list](https://fontysvenlo.github.io/animations/streams/?scenario=basics&step=8&detail=0);
- [a stream can be used only once](https://fontysvenlo.github.io/animations/streams/?scenario=statistics&step=21&detail=0);
- [`sorted` has seen every element](https://fontysvenlo.github.io/animations/streams/?scenario=presidents&step=19&detail=0);
- [`reduce` has combined the years of the three Democrats](https://fontysvenlo.github.io/animations/streams/?scenario=presidents&step=43&detail=0).

## How it works

- **The code students see:** [`code/streams/President.java`](../code/streams/President.java), a simplified version of the lesson's `President`. `Main.java` is generated from the scenario.
- **The model:** [`src/streams/model/`](../src/streams/model/):
  - `scenarios.ts`: the scenarios and the generated `Main.java`;
  - `simulate.ts`: the steps. It follows what the JDK does for a sequential stream: each element is pushed through the operations by the terminal operation, and `sorted` buffers until the end;
  - `links.ts`: the steps linked above and from the lesson. The tests check that they still show what they promise.
- **The page:** [`src/streams/`](../src/streams/): `App.svelte`, the components (controls, conveyor belt, elements table), the session and the URL.
- **Golden test:** [`java.test.ts`](../src/streams/model/java.test.ts) compiles each `Main.java` with `--release 17` and runs it:
  - the output must be what the console shows;
  - in a second `Main`, every lambda logs its call. Those calls must come in the order the belt shows. That checks the element-by-element order, `sorted` holding them back, and that `count` and `average` really run the lambdas (since Java 9, `count` can skip them when it knows the size).

Something wrong or unclear? See [Report a problem or suggest an idea](../README.md#report-a-problem-or-suggest-an-idea).
