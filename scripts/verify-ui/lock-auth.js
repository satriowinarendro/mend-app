let attempts = 0;

// The first attempt is cancelled, and the second succeeds.
export async function authenticateAsync() {
  attempts += 1;
  return { success: attempts > 1 };
}
