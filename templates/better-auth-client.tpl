// Created by create-claude-app for decision pe.auth. See DECISIONS.md.
// Browser-side auth client for sign-in forms and the useSession hook. Authorization decisions
// still happen on the server; this is for UI state only.
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export const { signIn, signOut, signUp, useSession } = authClient;
