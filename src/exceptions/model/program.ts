import assemblerRaw from '../../../code/exceptions/assembler/Assembler.java?raw';
import presidentRaw from '../../../code/exceptions/entities/President.java?raw';
import databaseRaw from '../../../code/exceptions/logic/PresidentDatabase.java?raw';
import uiRaw from '../../../code/exceptions/userinterface/TextUserInterface.java?raw';
import { type SourceFile, parseSource } from '../../lib/lines.ts';

// The program students step through: a simplified version of the lesson's Presidents project, in
// the same four packages. The starter's search uses .get() where the full project has
// .orElse(null): the starter crashes when no president matches.

export type FileId = 'assembler' | 'ui' | 'db' | 'president';

/** A class of the program: its package, its file and its source. */
export interface JavaClass {
    readonly id: FileId;
    readonly name: string;
    readonly pkg: string;
    /** The path below code/exceptions, as javac needs it. */
    readonly path: string;
    readonly raw: string;
}

export const CLASSES: readonly JavaClass[] = [
    { id: 'assembler', name: 'Assembler', pkg: 'assembler', path: 'assembler/Assembler.java', raw: assemblerRaw },
    { id: 'ui', name: 'TextUserInterface', pkg: 'userinterface', path: 'userinterface/TextUserInterface.java', raw: uiRaw },
    { id: 'db', name: 'PresidentDatabase', pkg: 'logic', path: 'logic/PresidentDatabase.java', raw: databaseRaw },
    { id: 'president', name: 'President', pkg: 'entities', path: 'entities/President.java', raw: presidentRaw },
];

export type Variant = 'full' | 'starter';

const STARTER_SEARCH = ['.orElse(null);', '.get();'] as const;

/** The Java of a class, with its markers, as in the full project or the starter. */
export function rawSource(cls: JavaClass, variant: Variant): string {
    if (variant === 'full' || cls.id !== 'db') return cls.raw;
    if (!cls.raw.includes(STARTER_SEARCH[0])) throw new Error('The starter variant replaces .orElse(null)');
    return cls.raw.replace(STARTER_SEARCH[0], STARTER_SEARCH[1]);
}

export const findClass = (id: FileId): JavaClass => CLASSES.find((c) => c.id === id)!;

const parsed = new Map<string, SourceFile>();

/** The source as shown (without the markers), and the lines of the markers. */
export function sourceOf(id: FileId, variant: Variant): SourceFile {
    const key = `${id}:${variant}`;
    let file = parsed.get(key);
    if (!file) parsed.set(key, (file = parseSource(rawSource(findClass(id), variant))));
    return file;
}

// The exception classes the program meets. Each one's superclass, and its package: the golden test
// checks these against the JDK.

export type ExceptionType =
    | 'Throwable'
    | 'Exception'
    | 'RuntimeException'
    | 'IOException'
    | 'FileSystemException'
    | 'NoSuchFileException'
    | 'AccessDeniedException'
    | 'IllegalArgumentException'
    | 'NumberFormatException'
    | 'NoSuchElementException';

export const SUPERCLASS: Readonly<Record<ExceptionType, ExceptionType | undefined>> = {
    Throwable: undefined,
    Exception: 'Throwable',
    RuntimeException: 'Exception',
    IOException: 'Exception',
    FileSystemException: 'IOException',
    NoSuchFileException: 'FileSystemException',
    AccessDeniedException: 'FileSystemException',
    IllegalArgumentException: 'RuntimeException',
    NumberFormatException: 'IllegalArgumentException',
    NoSuchElementException: 'RuntimeException',
};

export const PACKAGE: Readonly<Record<ExceptionType, string>> = {
    Throwable: 'java.lang',
    Exception: 'java.lang',
    RuntimeException: 'java.lang',
    IOException: 'java.io',
    FileSystemException: 'java.nio.file',
    NoSuchFileException: 'java.nio.file',
    AccessDeniedException: 'java.nio.file',
    IllegalArgumentException: 'java.lang',
    NumberFormatException: 'java.lang',
    NoSuchElementException: 'java.util',
};

/** The type and its superclasses, up to Throwable. */
export function chainOf(type: ExceptionType): ExceptionType[] {
    const chain: ExceptionType[] = [];
    for (let t: ExceptionType | undefined = type; t; t = SUPERCLASS[t]) chain.push(t);
    return chain;
}

/** Whether an exception of `type` is a `target`: what a catch block checks. */
export const isA = (type: ExceptionType, target: ExceptionType): boolean => chainOf(type).includes(target);

/** Checked: an Exception that isn't a RuntimeException. The compiler makes you catch or declare it. */
export const isChecked = (type: ExceptionType): boolean => isA(type, 'Exception') && !isA(type, 'RuntimeException');
