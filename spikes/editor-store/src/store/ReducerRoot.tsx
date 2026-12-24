// Option A: the reducer runs in a root component, and the state goes down by context.
import {
  createContext,
  useContext,
  useLayoutEffect,
  useReducer,
  type ReactNode,
} from 'react';
import type { EditorState, Model } from './core';
import type { ReducerStore } from './reducerStore';

const StateContext = createContext<EditorState | null>(null);
const replaceModel = (_: Model, next: Model) => next;

export function ReducerRoot(props: {
  store: ReducerStore;
  children: ReactNode;
}) {
  const [model, dispatch] = useReducer(
    replaceModel,
    undefined,
    props.store.getModel,
  );
  useLayoutEffect(() => props.store.connect(dispatch), [props.store]);
  // probe-start: what React has rendered, for the checks only.
  useLayoutEffect(() => {
    window.renderedState = model.state;
  });
  // probe-end
  return (
    <StateContext.Provider value={model.state}>
      {props.children}
    </StateContext.Provider>
  );
}

export function useReducerState<Value>(select: (s: EditorState) => Value) {
  return select(useContext(StateContext)!);
}
