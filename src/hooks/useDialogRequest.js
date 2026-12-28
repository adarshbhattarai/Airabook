import { useLocation, useNavigate } from 'react-router-dom';

/** Router state that opens a dialog on the page it leads to. The page reads it with useDialogRequest. */
export const dialogRequest = (name) => ({ openDialog: name });

/** Whether this page was opened to show the dialog `name`. Call `done` once it is open, so a refresh doesn't repeat it. */
export const useDialogRequest = (name) => {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  return {
    requested: state?.openDialog === name,
    done: () => navigate({ pathname, search, hash }, { replace: true, state: { ...state, openDialog: undefined } }),
  };
};
