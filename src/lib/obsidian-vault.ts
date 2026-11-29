import { DEFAULT_OBSIDIAN_NOTE_TITLE, questionSvgObsidianFiles } from "@/lib/question-svg";

type PermissionState = "granted" | "denied" | "prompt";
type PermissionDescriptor = { mode: "readwrite" };

interface VaultWritable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface VaultFileHandle {
  getFile(): Promise<{ text(): Promise<string> }>;
  createWritable(): Promise<VaultWritable>;
}

export interface ObsidianVaultDirectoryHandle {
  name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<ObsidianVaultDirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<VaultFileHandle>;
  queryPermission?(descriptor: PermissionDescriptor): Promise<PermissionState>;
  requestPermission?(descriptor: PermissionDescriptor): Promise<PermissionState>;
}

type VaultPickerWindow = Window & {
  showDirectoryPicker?: (options: PermissionDescriptor) => Promise<ObsidianVaultDirectoryHandle>;
};

const DB_NAME = "snapsolve-obsidian-vault";
const STORE_NAME = "settings";
const VAULT_KEY = "directory-handle";

function openVaultStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getSavedVault(): Promise<ObsidianVaultDirectoryHandle | undefined> {
  const db = await openVaultStore();
  return new Promise((resolve, reject) => {
    let handle: ObsidianVaultDirectoryHandle | undefined;
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(VAULT_KEY);
    request.onsuccess = () => { handle = request.result as ObsidianVaultDirectoryHandle | undefined; };
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => { db.close(); resolve(handle); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error); };
  });
}

async function storeVault(handle: ObsidianVaultDirectoryHandle): Promise<void> {
  const db = await openVaultStore();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(handle, VAULT_KEY);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error); };
  });
}

function getDirectoryPicker() {
  if (isEmbeddedFrame()) {
    throw new Error(VAULT_FRAME_MESSAGE);
  }
  const picker = (window as VaultPickerWindow).showDirectoryPicker;
  if (!picker) {
    throw new Error("Is browser me seedha Vault save supported nahi hai. Desktop Chrome ya Edge use karein.");
  }
  return picker.bind(window);
}

export const VAULT_FRAME_MESSAGE = "Editor preview ke andar folder nahi chuna ja sakta. App ko naye tab me kholkar Vault save karein.";

export function isEmbeddedFrame() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

async function selectVault(): Promise<ObsidianVaultDirectoryHandle> {
  const handle = await getDirectoryPicker()({ mode: "readwrite" });
  await storeVault(handle);
  return handle;
}

async function ensureWritePermission(handle: ObsidianVaultDirectoryHandle) {
  const descriptor = { mode: "readwrite" } as const;
  const currentPermission = await handle.queryPermission?.(descriptor);
  if (currentPermission === "granted") return;
  const permission = await handle.requestPermission?.(descriptor);
  if (permission !== "granted") {
    throw new Error("Vault folder ko write permission dein, phir dobara try karein.");
  }
}

async function writeTextFile(directory: ObsidianVaultDirectoryHandle, name: string, contents: string) {
  const file = await directory.getFileHandle(name, { create: true });
  const writable = await file.createWritable();
  await writable.write(contents);
  await writable.close();
}

export async function writeQuestionFilesToVault(
  vault: ObsidianVaultDirectoryHandle,
  question: string,
  svg: string,
  noteTitle = DEFAULT_OBSIDIAN_NOTE_TITLE,
  questionKey?: string,
) {
  const files = questionSvgObsidianFiles(question, svg, noteTitle, questionKey);
  const noteHandle = await vault.getFileHandle(files.noteName, { create: true });
  const existingNote = await (await noteHandle.getFile()).text();
  const isAlreadySaved = existingNote.includes(files.marker);
  const attachments = await vault.getDirectoryHandle("attachments", { create: true });
  await writeTextFile(attachments, files.imagePath.slice("attachments/".length), files.svg);
  if (!isAlreadySaved) {
    const separator = existingNote.length === 0
      ? ""
      : existingNote.endsWith("\n\n")
        ? ""
        : existingNote.endsWith("\n")
          ? "\n"
          : "\n\n";
    const updatedNote = existingNote.length === 0
      ? files.emptyNote
      : `${existingNote}${separator}${files.section}`;
    await writeTextFile(vault, files.noteName, updatedNote);
  }
  return files.noteName;
}

export async function chooseObsidianVault(): Promise<string> {
  const handle = await selectVault();
  return handle.name;
}

export async function saveQuestionToObsidianVault(
  question: string,
  svg: string,
  noteTitle = DEFAULT_OBSIDIAN_NOTE_TITLE,
  questionKey?: string,
): Promise<string> {
  let handle = await getSavedVault();
  if (!handle) handle = await selectVault();
  await ensureWritePermission(handle);
  return writeQuestionFilesToVault(handle, question, svg, noteTitle, questionKey);
}
