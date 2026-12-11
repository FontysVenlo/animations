# Exception Visualiser

**[Open the animation](https://fontysvenlo.github.io/animations/exceptions/)** · Goes with: Java, MOOC part 11: exceptions · [All animations](../README.md)

The lesson's Presidents program, a text user interface over a `PresidentDatabase`, while an exception travels down the call stack. The call stack is drawn top first, as in a stack trace. Each method shows the line it is at, the `try` it is in and that try's catch blocks. The exception is beside the method on top of the stack, with its type, its message, whether it is checked, and its superclasses. Stepping through, you see:

1. **Thrown:** a `throw`, or a JDK method such as `Integer.parseInt` or `Optional.get`, makes the exception. The exception remembers the call stack at that moment: that becomes its stack trace.
2. **Down the call stack:** the exception comes back in the method that made the call. If that line isn't in a `try`, or none of the try's catch blocks fits, the method ends there, and the rest of it is skipped. A `throws` clause says the method passes the exception on.
3. **Caught:** Java checks the catch blocks in order, top to bottom. The first whose type the exception *is* catches it: its own class or a superclass, so `catch (IOException e)` also catches an `AccessDeniedException`. The program goes on in that catch block.
4. **Not caught:** if the exception leaves `main`, the program stops and Java prints the stack trace, in red in the console.

A try-with-resources shows its resource: open, closed at the end of the `try`, or never opened when making it threw.

There are five scenarios. Each has the commands the user types:
- *Not caught: the starter’s search crashes*: the lesson's starter, whose `searchByName` calls `get()` on an empty `Optional`. Nothing catches the `NoSuchElementException`;
- *Caught in the same method: readNumber*: `readNumber` catches a `NumberFormatException` and asks again;
- *Thrown by a constructor, caught by its caller*: `President` throws an `IllegalArgumentException`, and `addPresident` catches it. No object is made;
- *Passed on with throws: a file that doesn’t exist*: `Files.lines` throws a `NoSuchFileException`. The database's `load` declares `throws IOException`, and the first catch block in the user interface catches it;
- *The second catch: a file you may not read*: an `AccessDeniedException` doesn't fit the first catch block; `catch (IOException e)` catches it.

The Variables tab shows the variables of each method on the call stack, `e` in the catch block included.

## Links

The address bar holds the scenario and the step: `?scenario=load-denied&step=9`. For example:
- [`get()` on an empty `Optional` throws](https://fontysvenlo.github.io/animations/exceptions/?scenario=search-crash&step=15);
- [`search()` ends, as the line isn't in a `try`](https://fontysvenlo.github.io/animations/exceptions/?scenario=search-crash&step=17);
- [nothing caught it: the stack trace](https://fontysvenlo.github.io/animations/exceptions/?scenario=search-crash&step=20);
- [a catch block in a loop: ask again](https://fontysvenlo.github.io/animations/exceptions/?scenario=read-number&step=9);
- [a constructor throws: no object is made](https://fontysvenlo.github.io/animations/exceptions/?scenario=constructor&step=12);
- [`throws IOException` passes the exception on](https://fontysvenlo.github.io/animations/exceptions/?scenario=load-missing&step=7);
- [the first catch block doesn't fit](https://fontysvenlo.github.io/animations/exceptions/?scenario=load-denied&step=8);
- [`catch (IOException e)` catches a subclass](https://fontysvenlo.github.io/animations/exceptions/?scenario=load-denied&step=9).

## How it works

- **The code students see:** [`code/exceptions/`](../code/exceptions/), the lesson's Presidents program cut down to `load`, `search` and `add`, in its packages: `assembler`, `userinterface`, `logic` and `entities`. The starter differs in one line: `searchByName` ends with `.get()` instead of `.orElse(null)`.
- **The model:** [`src/exceptions/model/`](../src/exceptions/model/):
  - `program.ts`: the code files, and the exception classes with their superclasses and packages;
  - `scenarios.ts`: the scenarios, with what the user types and the files in the working directory;
  - `simulate.ts`: the steps. It mirrors the Java methods. A Java exception travels as a JavaScript exception, and each method it passes records a step: it ends, or Java checks its catch blocks;
  - `links.ts`: the steps linked above. The tests check that they still show what they promise.
- **The page:** [`src/exceptions/`](../src/exceptions/): `App.svelte`, the components (controls, call stack, console), the session and the URL.
- **Golden test:** [`java.test.ts`](../src/exceptions/model/java.test.ts) compiles the program, the full version and the starter, with `--release 17` and runs every scenario with its input and files:
  - System.out must be what the console shows, line by line, and System.err the stack trace. Line numbers inside the JDK differ per version, so they are left out;
  - a second program checks the superclass and package of every exception class, which are checked, and what `Files.lines`, `Integer.parseInt` and `Optional.get` throw.
  The unreadable file can't be tested as root, which can read any file; that scenario is skipped then.

Something wrong or unclear? See [Report a problem or suggest an idea](../README.md#report-a-problem-or-suggest-an-idea).
