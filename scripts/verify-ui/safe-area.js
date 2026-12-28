// Browser screenshots have no OS status bar or safe-area insets.
export { View as SafeAreaView } from "react-native-web";
export const useSafeAreaInsets = () => ({
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
});
