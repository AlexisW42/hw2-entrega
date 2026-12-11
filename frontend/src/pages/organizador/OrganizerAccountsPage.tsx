import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Pencil, Plus, Store, Trash2, UserPlus, Users } from 'lucide-react'
import { apiFetch, ApiError } from '@/lib/api'
import { hydrateFromServer, type ApiStand } from '@/lib/apiSync'
import { useAuth } from '@/store/auth'
import { useToast } from '@/store/toast'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Spinner } from '@/components/ui/Spinner'

interface ApiUserRecord {
  id: number
  name: string
  email: string
  roles: Array<{ id: number; name: string }>
}

export function OrganizerAccountsPage() {
  const currentUser = useAuth((state) => state.user)
  const [users, setUsers] = useState<ApiUserRecord[]>([])
  const [stands, setStands] = useState<ApiStand[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ApiUserRecord | null>(null)
  const [saving, setSaving] = useState(false)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'emprendedor' | 'organizador'>('emprendedor')
  const [standName, setStandName] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [usersRes, standsRes] = await Promise.all([
        apiFetch<ApiUserRecord[]>('/api/users'),
        apiFetch<{ data: ApiStand[] }>('/api/stands?per_page=100&only_active=0'),
      ])
      setUsers(usersRes)
      setStands(standsRes.data)
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudieron cargar las cuentas',
        description: err instanceof ApiError ? err.message : 'Verifica la conexión con la API.',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const openCreate = () => {
    setEditing(null)
    setName('')
    setEmail('')
    setPassword('')
    setRole('emprendedor')
    setStandName('')
    setModalOpen(true)
  }

  const openEdit = (user: ApiUserRecord) => {
    setEditing(user)
    setName(user.name)
    setEmail(user.email)
    setPassword('')
    setRole((user.roles?.[0]?.name as 'emprendedor' | 'organizador') ?? 'emprendedor')
    setStandName('')
    setModalOpen(true)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            ...(password.trim() ? { password: password.trim() } : {}),
            roles: [role],
          }),
        })
        useToast.getState().push({ tone: 'success', title: 'Cuenta actualizada' })
      } else {
        const created = await apiFetch<ApiUserRecord>('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
            roles: [role],
          }),
        })

        if (role === 'emprendedor' && standName.trim()) {
          await apiFetch('/api/stands', {
            method: 'POST',
            body: JSON.stringify({
              user_id: created.id,
              name: standName.trim(),
            }),
          })
        }

        useToast.getState().push({ tone: 'success', title: 'Cuenta creada' })
      }

      setModalOpen(false)
      await Promise.all([loadData(), hydrateFromServer()])
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'Error guardando cuenta',
        description: err instanceof ApiError ? err.message : 'Intenta nuevamente.',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (user: ApiUserRecord) => {
    if (String(user.id) === currentUser?.id) {
      useToast.getState().push({ tone: 'warning', title: 'No puedes eliminar tu propia cuenta activa' })
      return
    }
    if (!window.confirm(`¿Eliminar la cuenta de "${user.name}" (${user.email})?`)) return
    try {
      await apiFetch(`/api/users/${user.id}`, { method: 'DELETE' })
      useToast.getState().push({ tone: 'info', title: 'Cuenta eliminada' })
      await Promise.all([loadData(), hydrateFromServer()])
    } catch (err) {
      useToast.getState().push({
        tone: 'warning',
        title: 'No se pudo eliminar',
        description: err instanceof ApiError ? err.message : undefined,
      })
    }
  }

  const standsOf = (userId: number) => stands.filter((s) => s.user_id === userId)

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow="Administración"
        title="Cuentas y Emprendedores"
        description="Crea, edita o elimina cuentas de emprendedores y organizadores."
        actions={
          <Button icon={<UserPlus className="h-4 w-4" />} onClick={openCreate}>
            Nueva cuenta
          </Button>
        }
      />

      {loading ? (
        <div className="card grid place-items-center py-14">
          <Spinner className="h-6 w-6 text-accent" />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="Sin cuentas registradas"
          description="Crea la primera cuenta de emprendedor."
          action={
            <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Nueva cuenta
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {users.map((user) => {
            const userRole = user.roles?.[0]?.name ?? 'emprendedor'
            const userStands = standsOf(user.id)
            return (
              <div key={user.id} className="card card-pad flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-display text-base font-semibold">{user.name}</p>
                      <Badge tone={userRole === 'organizador' ? 'accent' : 'electric'}>
                        {userRole}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">{user.email}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(user)}
                      aria-label={`Editar ${user.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {String(user.id) !== currentUser?.id && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDelete(user)}
                        aria-label={`Eliminar ${user.name}`}
                      >
                        <Trash2 className="h-4 w-4 text-danger" />
                      </Button>
                    )}
                  </div>
                </div>

                {userStands.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-t border-line pt-2.5 text-xs text-ink-soft">
                    {userStands.map((s) => (
                      <span
                        key={s.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-0.5"
                      >
                        <Store className="h-3 w-3 text-accent" />
                        {s.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar cuenta' : 'Nueva cuenta'}
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="Nombre" htmlFor="acc-name">
            <Input
              id="acc-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. María Pérez"
            />
          </Field>
          <Field label="Correo" htmlFor="acc-email">
            <Input
              id="acc-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="emprendedor@feria.com"
            />
          </Field>
          <Field
            label={editing ? 'Nueva contraseña (opcional)' : 'Contraseña'}
            htmlFor="acc-password"
          >
            <Input
              id="acc-password"
              type="password"
              required={!editing}
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres"
            />
          </Field>
          <Field label="Rol" htmlFor="acc-role">
            <Select
              id="acc-role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'emprendedor' | 'organizador')}
            >
              <option value="emprendedor">Emprendedor</option>
              <option value="organizador">Organizador</option>
            </Select>
          </Field>

          {!editing && role === 'emprendedor' && (
            <Field label="Nombre del stand inicial (opcional)" htmlFor="acc-stand">
              <Input
                id="acc-stand"
                value={standName}
                onChange={(e) => setStandName(e.target.value)}
                placeholder="Ej. Café El Hall"
              />
            </Field>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear cuenta'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
