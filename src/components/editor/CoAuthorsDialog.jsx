import React from 'react';
import { UserPlus, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

export default function CoAuthorsDialog({
  open,
  onOpenChange,
  book,
  user,
  isOwner,
  collaborationPermissions,
  slotLimit,
  slotsFull,
  actionsDisabled,
  userSearchQuery,
  setUserSearchQuery,
  searchResults,
  isSearching,
  getSearchResultAccessState,
  inviteCanManageMedia,
  setInviteCanManageMedia,
  inviteCanInviteCoAuthors,
  setInviteCanInviteCoAuthors,
  isSendingVerificationEmail,
  verificationEmailSent,
  handleSendVerificationEmail,
  handleInviteCoAuthor,
  coAuthorUsers,
  permissionSavingUid,
  handleRemoveCoAuthor,
  handleCoAuthorPermissionToggle,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${dialogCardClass} max-w-lg`}>
        <DialogHeader className="mb-4">
          <DialogTitle>Manage Co-Authors</DialogTitle>
          <DialogDescription>
            Invite users to collaborate on this book. Co-authors can edit pages but cannot delete chapters.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          {!user?.emailVerified && (
            <div className="rounded-card border border-warning/40 bg-warning/10 px-3 py-2 text-small text-foreground space-y-2">
              <p>Verify your email before inviting collaborators.</p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                                    onClick={handleSendVerificationEmail}
                  disabled={isSendingVerificationEmail || verificationEmailSent}
                >
                  {verificationEmailSent ? 'Sent' : (isSendingVerificationEmail ? 'Sending...' : 'Send verification email')}
                </Button>
                {verificationEmailSent && (
                  <p className="text-tiny text-muted-foreground">
                    Sent. Check your inbox and spam folder.
                  </p>
                )}
              </div>
            </div>
          )}

          {slotsFull && (
            <div className="rounded-card border border-warning/40 bg-warning/10 px-3 py-2 text-small text-foreground">
              Co-author limit reached. This book allows up to {slotLimit} total co-author slots (active + pending invites).
            </div>
          )}

          {/* Search Input */}
          <div className="space-y-2">
            <Input
              placeholder="Search by username or email..."
              value={userSearchQuery}
              onChange={(e) => setUserSearchQuery(e.target.value)}
              className="w-full"
              disabled={actionsDisabled}
            />
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <p className="text-xs text-muted-foreground">Invite permissions</p>
              <div className="flex items-center gap-4">
                <label className="text-xs flex items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    checked={inviteCanManageMedia}
                    onChange={(e) => setInviteCanManageMedia(e.target.checked)}
                    disabled={actionsDisabled}
                  />
                  Can manage media
                </label>
                {isOwner && (
                  <label className="text-xs flex items-center gap-2 text-foreground">
                      <input
                        type="checkbox"
                        checked={inviteCanInviteCoAuthors}
                        onChange={(e) => setInviteCanInviteCoAuthors(e.target.checked)}
                        disabled={actionsDisabled}
                      />
                    Can invite co-authors
                  </label>
                )}
              </div>
            </div>
            {isSearching && (
              <p className="text-sm text-muted-foreground mt-2">Searching...</p>
            )}
          </div>

          {/* Search Results */}
          {searchResults.length > 0 && (
            <div className="coauthor-search-results border border-border rounded-card p-1 max-h-48 overflow-y-auto">
              {searchResults.map((searchUser) => {
                const accessState = getSearchResultAccessState(searchUser.id);
                const isOwnerResult = accessState === 'owner';
                const isCoAuthorResult = accessState === 'coauthor';
                const isSelfResult = accessState === 'self';
                const isAlreadyInBook = isOwnerResult || isCoAuthorResult || isSelfResult;
                const inviteDisabledForResult = actionsDisabled || isAlreadyInBook;
                const buttonLabel = isOwnerResult
                  ? 'Owner'
                  : isCoAuthorResult
                    ? 'Co-author'
                    : isSelfResult
                      ? 'You'
                      : 'Invite';

                return (
                  <div
                    key={searchUser.id}
                    className="coauthor-search-result-item flex items-center justify-between p-2 rounded"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {searchUser.photoURL ? (
                        <img
                          src={searchUser.photoURL}
                          alt={searchUser.displayName || 'User'}
                          className="h-9 w-9 rounded-full object-cover border border-border shrink-0"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center text-xs font-semibold shrink-0 border border-border">
                          {(searchUser.displayName || searchUser.email || 'U').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-foreground truncate">{searchUser.displayName || 'Unknown User'}</p>
                          {isOwnerResult && (
                            <span className="coauthor-search-result-badge coauthor-search-result-badge-owner text-[10px] px-2 py-0.5 rounded-control">Owner</span>
                          )}
                          {isCoAuthorResult && (
                            <span className="coauthor-search-result-badge coauthor-search-result-badge-member text-[10px] px-2 py-0.5 rounded-control">Already co-author</span>
                          )}
                          {isSelfResult && (
                            <span className="coauthor-search-result-badge coauthor-search-result-badge-self text-[10px] px-2 py-0.5 rounded-control">Your account</span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground truncate">{searchUser.email}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleInviteCoAuthor(searchUser)}
                      className="flex items-center gap-1"
                      disabled={inviteDisabledForResult}
                    >
                      <UserPlus className="h-4 w-4" />
                      {buttonLabel}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Current Co-Authors */}
          <div className="border-t pt-4">
            <h3 className="font-semibold text-foreground mb-2">Current Co-Authors</h3>
            {coAuthorUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No co-authors yet. Search for users above to invite them.
              </p>
            ) : (
              <div className="space-y-2">
                {coAuthorUsers.map((coAuthorUser) => {
                  const permissions = {
                    canManageMedia: !!book?.memberPermissions?.[coAuthorUser.id]?.canManageMedia,
                    canInviteCoAuthors: !!book?.memberPermissions?.[coAuthorUser.id]?.canInviteCoAuthors,
                    canManagePendingInvites: !!book?.memberPermissions?.[coAuthorUser.id]?.canManagePendingInvites,
                    canRemoveCoAuthors: !!book?.memberPermissions?.[coAuthorUser.id]?.canRemoveCoAuthors,
                  };
                  const isSavingPermissions = permissionSavingUid === coAuthorUser.id;
                  return (
                    <div
                      key={coAuthorUser.id}
                      className="p-2 bg-muted rounded border border-border/70 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="text-sm font-medium text-foreground">{coAuthorUser.displayName || 'Unknown User'}</p>
                            <p className="text-xs text-muted-foreground">{coAuthorUser.email}</p>
                          </div>
                          <span className="rounded-control bg-secondary px-2 py-0.5 text-tiny text-secondary-foreground">Co-author</span>
                        </div>
                        {collaborationPermissions.canRemoveCoAuthors && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveCoAuthor(coAuthorUser.id)}
                            className="text-red-600 hover:text-red-700"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      {isOwner && (
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          {[
                            ['canManageMedia', 'Manage media'],
                            ['canInviteCoAuthors', 'Invite co-authors'],
                            ['canManagePendingInvites', 'Manage pending invites'],
                            ['canRemoveCoAuthors', 'Remove co-authors'],
                          ].map(([field, label]) => (
                            <label key={field} className="flex items-center gap-2 text-foreground">
                              <input
                                type="checkbox"
                                checked={permissions[field]}
                                disabled={isSavingPermissions}
                                onChange={(e) => handleCoAuthorPermissionToggle(coAuthorUser.id, field, e.target.checked)}
                              />
                              {label}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
