import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import UserModel from "../models/user.model";
import { getDataDir } from "./localStore";

export interface StoredUser {
  id: string;
  _id: string;
  clerkUserId?: string;
  name: string;
  email: string;
  profilePicture?: string | null;
  createdAt: string;
  omitPassword: () => Omit<StoredUser, "omitPassword">;
}

const DATA_DIR = getDataDir();
const USERS_FILE = path.join(DATA_DIR, "users.json");

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify([], null, 2), "utf-8");
  }
}

function readLocalUsers(): any[] {
  ensureDataFile();
  try {
    const content = fs.readFileSync(USERS_FILE, "utf-8");
    return JSON.parse(content || "[]");
  } catch {
    return [];
  }
}

function writeLocalUsers(users: any[]) {
  ensureDataFile();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
}

function wrapUser(localUser: any) {
  return {
    ...localUser,
    id: localUser.id || localUser._id,
    _id: localUser._id || localUser.id,
    omitPassword: () => {
      const copy = { ...localUser };
      delete copy.password;
      return copy;
    },
  };
}

export async function findUserByEmail(email: string): Promise<any | null> {
  const normalizedEmail = email.toLowerCase().trim();

  if (mongoose.connection.readyState === 1) {
    try {
      const user = await (UserModel as any).findOne({ email: normalizedEmail });
      if (user) return user;
    } catch (e) {
      console.warn("MongoDB find failed, checking local store:", e);
    }
  }

  const users = readLocalUsers();
  const localUser = users.find((u) => String(u.email || "").toLowerCase() === normalizedEmail);
  return localUser ? wrapUser(localUser) : null;
}

export async function findUserById(id: string): Promise<any | null> {
  if (mongoose.connection.readyState === 1) {
    try {
      if (mongoose.Types.ObjectId.isValid(id)) {
        const user = await (UserModel as any).findById(id);
        if (user) return user;
      }
    } catch (e) {
      console.warn("MongoDB findById failed, checking local store:", e);
    }
  }

  const users = readLocalUsers();
  const localUser = users.find((u) => u.id === id || u._id === id);
  return localUser ? wrapUser(localUser) : null;
}

export async function updateUserRecord(
  userId: string,
  updateData: { name?: string | undefined; profilePicture?: string | undefined }
): Promise<any | null> {
  if (mongoose.connection.readyState === 1) {
    try {
      if (mongoose.Types.ObjectId.isValid(userId)) {
        const updated = await (UserModel as any).findByIdAndUpdate(
          userId,
          { $set: updateData },
          { new: true }
        );
        if (updated) return updated;
      }
    } catch (e) {
      console.warn("MongoDB update failed, checking local store:", e);
    }
  }

  const users = readLocalUsers();
  const idx = users.findIndex((u) => u.id === userId || u._id === userId);
  if (idx === -1) return null;

  users[idx] = { ...users[idx], ...updateData, updatedAt: new Date().toISOString() };
  writeLocalUsers(users);
  return wrapUser(users[idx]);
}
