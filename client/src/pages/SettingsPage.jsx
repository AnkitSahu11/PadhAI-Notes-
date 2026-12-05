import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { Alert, Button, Card, Input, Modal } from '../components/ui';

export function SettingsPage() {
  const { user, clearUser } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function handlePasswordChange(e) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwSubmitting(true);
    try {
      await apiRequest('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Your password has been updated. Other active sessions were signed out.');
    } catch (err) {
      setPwError(err.message || 'Could not update password.');
    } finally {
      setPwSubmitting(false);
    }
  }

  async function handleDeleteAccount(e) {
    e.preventDefault();
    setDeleteError('');
    setDeleting(true);
    try {
      await apiRequest('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      clearUser();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(err.message || 'Could not delete account. Verify your password.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl font-medium text-ink">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Manage your account credentials and stored study data.
        </p>
      </header>

      <div className="mt-6 space-y-6">
        <Card>
          <h2 className="font-serif text-lg font-medium text-ink">Account</h2>
          <dl className="mt-4 divide-y divide-border text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <dt className="text-ink-muted">Name</dt>
              <dd className="font-medium text-ink">{user?.name}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <dt className="text-ink-muted">Email</dt>
              <dd className="break-all font-medium text-ink">{user?.email}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <h2 className="font-serif text-lg font-medium text-ink">Change password</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Updating your password revokes refresh tokens on other devices.
          </p>

          {pwError && (
            <Alert variant="error" className="mt-4">
              {pwError}
            </Alert>
          )}
          {pwSuccess && (
            <Alert variant="success" className="mt-4">
              {pwSuccess}
            </Alert>
          )}

          <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
            <Input
              label="Current password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              hint="Minimum 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button type="submit" loading={pwSubmitting}>
              Update password
            </Button>
          </form>
        </Card>

        <Card className="border-danger-border">
          <h2 className="font-serif text-lg font-medium text-danger">Delete account</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Permanently remove your profile, uploaded PDFs, indexed chunks, and chat history. This
            cannot be undone.
          </p>
          <div className="mt-4">
            <Button
              variant="danger-outline"
              onClick={() => {
                setDeleteError('');
                setDeletePassword('');
                setDeleteOpen(true);
              }}
            >
              Delete account and all data
            </Button>
          </div>
        </Card>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Delete your account?"
        description="Every document, indexed page chunk, and conversation tied to your account will be permanently erased."
      >
        {deleteError && (
          <Alert variant="error" className="mb-4">
            {deleteError}
          </Alert>
        )}
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <Input
            label="Enter your password to confirm"
            type="password"
            autoComplete="current-password"
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setDeleteOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={deleting}>
              Delete permanently
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
