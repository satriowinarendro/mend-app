import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  FlatList,
  ScrollView,
  TextInput,
  View,
  type ScrollViewProps,
  type ScrollViewInstance,
  type FlatListProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
  type ViewInstance,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { spacing } from "../theme";
import {
  focusedScrollDelta,
  unhandledEdges,
  type SafeEdge,
} from "./layoutMath";

type Edge = SafeEdge;
const InsetOwnership = createContext<readonly Edge[]>([]);

// Each surface owns only the edges not already handled by its parent.
export function SafeAreaFrame({
  children,
  edges,
  handledByParent = [],
  style,
}: {
  children: ReactNode;
  edges: readonly Edge[];
  handledByParent?: readonly Edge[];
  style?: StyleProp<ViewStyle>;
}) {
  const parent = useContext(InsetOwnership);
  const remaining = unhandledEdges(edges, [...parent, ...handledByParent]);
  const owned = [...parent, ...handledByParent, ...edges];
  return (
    <InsetOwnership.Provider value={owned}>
      <SafeAreaView edges={remaining} style={style}>
        {children}
      </SafeAreaView>
    </InsetOwnership.Provider>
  );
}

type KeyboardFocus = {
  focus: (input: TextInputInstance | null) => void;
  blur: (input: TextInputInstance | null) => void;
  reveal: (preferEnd?: boolean) => void;
};
const KeyboardFocusContext = createContext<KeyboardFocus | null>(null);

// The avoiding view owns the IME overlap. Its direct parent measures the
// window position, including any native header or custom tab header.
export function KeyboardViewport({
  children,
  onScrollBy,
  getViewport,
}: {
  children: ReactNode;
  onScrollBy?: (delta: number) => void;
  getViewport?: () => Pick<ViewInstance, "measureInWindow"> | null;
}) {
  const frame = useRef<ViewInstance>(null);
  const visible = useRef<ViewInstance>(null);
  const input = useRef<TextInputInstance | null>(null);
  const [windowTop, setWindowTop] = useState(0);
  const scheduled = useRef<number | null>(null);

  const reveal = useCallback(
    (preferEnd = false) => {
      if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
      scheduled.current = requestAnimationFrame(() => {
        scheduled.current = null;
        const viewport = getViewport?.() ?? visible.current;
        if (!Keyboard.isVisible() || !input.current || !viewport) return;
        const focused = input.current;
        viewport.measureInWindow((_x, top, _width, height) => {
          if (input.current !== focused) return;
          focused.measureInWindow((_ix, inputTop, _iw, inputHeight) => {
            if (input.current !== focused || height <= 0) return;
            const delta = focusedScrollDelta(
              top,
              height,
              inputTop,
              inputHeight,
              preferEnd,
            );
            if (delta) onScrollBy?.(delta);
          });
        });
      });
    },
    [getViewport, onScrollBy],
  );
  const focus = useCallback(
    (next: TextInputInstance | null) => {
      input.current = next;
      if (next) reveal();
    },
    [reveal],
  );
  const blur = useCallback((previous: TextInputInstance | null) => {
    if (input.current === previous) input.current = null;
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => reveal());
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
      scheduled.current = null;
    });
    return () => {
      show.remove();
      hide.remove();
      if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
    };
  }, [reveal]);
  const value = useMemo(() => ({ focus, blur, reveal }), [focus, blur, reveal]);
  return (
    <View
      ref={frame}
      collapsable={false}
      style={{ flex: 1 }}
      onLayout={() => {
        frame.current?.measureInWindow((_x, y) => setWindowTop(y));
        reveal();
      }}
    >
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={windowTop}
        style={{ flex: 1 }}
      >
        <View
          ref={visible}
          collapsable={false}
          style={{ flex: 1 }}
          onLayout={() => reveal()}
        >
          <KeyboardFocusContext.Provider value={value}>
            {children}
          </KeyboardFocusContext.Provider>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

export const FormTextInput = forwardRef<TextInputInstance, TextInputProps>(
  function FormTextInput(
    { onFocus, onBlur, onContentSizeChange, ...props },
    ref,
  ) {
    const keyboard = useContext(KeyboardFocusContext);
    const native = useRef<TextInputInstance>(null);
    const focused = useRef<TextInputInstance>(null);
    const setRef = useCallback(
      (node: TextInputInstance | null) => {
        native.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );
    useEffect(
      () => () => {
        keyboard?.blur(focused.current);
      },
      [keyboard],
    );
    return (
      <TextInput
        {...props}
        ref={setRef}
        onFocus={(event) => {
          focused.current = native.current;
          keyboard?.focus(native.current);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          keyboard?.blur(focused.current);
          focused.current = null;
          onBlur?.(event);
        }}
        onContentSizeChange={(event) => {
          if (focused.current) keyboard?.reveal(true);
          onContentSizeChange?.(event);
        }}
      />
    );
  },
);

export function KeyboardScrollView({ onScroll, ...props }: ScrollViewProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const scrollBy = useCallback((delta: number) => {
    scroll.current?.scrollTo({
      y: Math.max(0, offset.current + delta),
      animated: true,
    });
  }, []);
  return (
    <KeyboardViewport onScrollBy={scrollBy}>
      <ScrollView
        {...props}
        ref={scroll}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
          onScroll?.(event);
        }}
      />
    </KeyboardViewport>
  );
}

export function KeyboardFlatList<T>({
  ref,
  onScroll,
  ...props
}: FlatListProps<T> & { ref?: React.Ref<FlatList<T>> }) {
  const list = useRef<FlatList<T>>(null);
  const offset = useRef(0);
  const scrollBy = useCallback((delta: number) => {
    list.current?.scrollToOffset({
      offset: Math.max(0, offset.current + delta),
      animated: true,
    });
  }, []);
  const setRef = useCallback(
    (node: FlatList<T> | null) => {
      list.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  return (
    <KeyboardViewport onScrollBy={scrollBy}>
      <FlatList
        {...props}
        ref={setRef}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
          onScroll?.(event);
        }}
      />
    </KeyboardViewport>
  );
}

// Native modals have their own window. Read their insets independently of
// the screen or tab that opened them.
export function useSheetInsets() {
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboard(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboard(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return {
    backdrop: { paddingTop: insets.top },
    sheet: {
      paddingLeft: insets.left,
      paddingRight: insets.right,
      paddingBottom: Math.max(keyboard ? 0 : insets.bottom, spacing.base),
    },
  };
}

export function useSheetScroll() {
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const attach = useCallback((node: ScrollViewInstance | null) => {
    scroll.current = node;
  }, []);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    [],
  );
  const onScrollBy = useCallback((delta: number) => {
    scroll.current?.scrollTo({
      y: Math.max(0, offset.current + delta),
      animated: true,
    });
  }, []);
  const getViewport = useCallback(
    () => scroll.current?.getNativeScrollRef() ?? null,
    [],
  );
  return { attach, onScroll, onScrollBy, getViewport };
}
