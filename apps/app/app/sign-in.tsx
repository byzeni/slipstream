import { Platform } from "react-native";
import { PasswordScreen } from "../src/signin/PasswordScreen.tsx";
import { SignInScreen } from "../src/signin/SignInScreen.tsx";

/**
 * Signing in: a TV shows a QR code a phone approves; a phone starts with username and password,
 * with the code as the other way, for a profile without a sign-in of its own.
 */
export default function SignInRoute() {
  return Platform.isTV ? <SignInScreen /> : <PasswordScreen />;
}
