import { describe, expect, it, vi } from "vitest";
import { writeQuestionFilesToVault, type ObsidianVaultDirectoryHandle } from "./obsidian-vault";

describe("direct Obsidian Vault saving", () => {
  function makeVault(initialFiles: Record<string, string> = {}) {
    const writtenFiles = new Map<string, string>(Object.entries(initialFiles));
    const makeFileHandle = (path: string) => ({
      getFile: vi.fn(async () => ({ text: async () => writtenFiles.get(path) ?? "" })),
      createWritable: vi.fn(async () => {
        let contents = "";
        return {
          write: vi.fn(async (value: string) => { contents = value; }),
          close: vi.fn(async () => { writtenFiles.set(path, contents); }),
        };
      }),
    });
    const attachments = {
      getDirectoryHandle: vi.fn(),
      getFileHandle: vi.fn(async (name: string) => makeFileHandle(`attachments/${name}`)),
    };
    const vault = {
      name: "My Vault",
      getDirectoryHandle: vi.fn(async () => attachments),
      getFileHandle: vi.fn(async (name: string) => makeFileHandle(name)),
    } as unknown as ObsidianVaultDirectoryHandle;
    return { vault, writtenFiles, attachments };
  }

  it("appends questions into one existing note and keeps each SVG embedded", async () => {
    const { vault, writtenFiles } = makeVault({
      "Snapsolve bio Quiz.md": "# Snapsolve bio Quiz\n\nMy existing notes stay here.\n",
    });

    const firstNote = await writeQuestionFilesToVault(vault, "Q1. First biology question?", "<svg>one</svg>", "Snapsolve bio Quiz", "chat-q1");
    const secondNote = await writeQuestionFilesToVault(vault, "Q2. Second biology question?", "<svg>two</svg>", "Snapsolve bio Quiz", "chat-q2");
    await writeQuestionFilesToVault(vault, "Q1. First biology question?", "<svg>one updated</svg>", "Snapsolve bio Quiz", "chat-q1");

    const note = writtenFiles.get("Snapsolve bio Quiz.md") ?? "";
    expect(firstNote).toBe("Snapsolve bio Quiz.md");
    expect(secondNote).toBe("Snapsolve bio Quiz.md");
    expect(vault.getDirectoryHandle).toHaveBeenCalledWith("attachments", { create: true });
    expect(note).toContain("My existing notes stay here.");
    expect(note).toContain("![[attachments/snapsolve-question-1-chat-q1.svg]]");
    expect(note).toContain("![[attachments/snapsolve-question-2-chat-q2.svg]]");
    expect(note.match(/<!-- snapsolve-question:chat-q1 -->/g)).toHaveLength(1);
    expect(note.match(/<!-- snapsolve-question:chat-q2 -->/g)).toHaveLength(1);
    expect(writtenFiles.get("attachments/snapsolve-question-1-chat-q1.svg")).toBe("<svg>one updated</svg>");
    expect(writtenFiles.has("snapsolve-question-1.md")).toBe(false);
    expect(writtenFiles.has("snapsolve-question-2.md")).toBe(false);
  });

  it("sends later saves to the newly selected note without changing the prior note", async () => {
    const { vault, writtenFiles } = makeVault();
    await writeQuestionFilesToVault(vault, "Q1. First?", "<svg>first</svg>", "Snapsolve bio Quiz", "q1");
    const originalNote = writtenFiles.get("Snapsolve bio Quiz.md");

    const noteName = await writeQuestionFilesToVault(vault, "Q2. Next?", "<svg>next</svg>", "Biology Revision", "q2");

    expect(noteName).toBe("Biology Revision.md");
    expect(writtenFiles.get("Snapsolve bio Quiz.md")).toBe(originalNote);
    expect(writtenFiles.get("Biology Revision.md")).toContain("![[attachments/snapsolve-question-2-q2.svg]]");
  });
});
