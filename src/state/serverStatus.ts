import {create} from 'zustand';

/** True while the API is answering with server errors (5xx / maintenance). Cleared by the next good response. */
export const useServerStatus = create<{down: boolean; status?: number}>(() => ({down: false}));
export const reportServerStatus = (down: boolean, status?: number) => {
  if (useServerStatus.getState().down !== down) {
    useServerStatus.setState({down, status});
  }
};
