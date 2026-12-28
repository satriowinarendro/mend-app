// TabFrame needs a router. Native navigation is covered by separate route tests.
export function useRouter() {
  return { push: () => {} };
}
