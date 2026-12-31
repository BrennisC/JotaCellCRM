"use client";
import { useState } from "react";
import { Eye, EyeOff, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import {
  ADMIN_ROLES,
  can,
  DEFAULT_ROLE,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type AdminRole,
} from "@/lib/roles";
import type { AdminData, TeamMember } from "./types";
import { Actions, Field, Modal, PageTitle } from "./form-parts";

type Submit = (
  path: string,
  body: Record<string, unknown>,
  method?: string,
) => Promise<unknown>;

const emptyForm = {
  name: "",
  email: "",
  password: "",
  role: DEFAULT_ROLE as AdminRole,
};

export function UsersSection({
  data,
  submit,
}: {
  data: AdminData;
  submit: Submit;
}) {
  const [modal, setModal] = useState(false),
    [busy, setBusy] = useState(false),
    [roleBusy, setRoleBusy] = useState(""),
    [error, setError] = useState(""),
    [form, setForm] = useState(emptyForm),
    [showPassword, setShowPassword] = useState(false);
  const canManage = can(data.admin.role, "users:manage");
  const openForm = () => {
    setForm(emptyForm);
    setError("");
    setShowPassword(false);
    setModal(true);
  };
  const remove = async (member: TeamMember) => {
    if (
      !window.confirm(
        `¿Quitar el acceso de ${member.name} (${member.email}) al panel administrativo?`,
      )
    )
      return;
    try {
      await submit("users", { id: member.id }, "DELETE");
    } catch {}
  };
  const changeRole = async (
    member: TeamMember,
    role: AdminRole,
    reset: () => void,
  ) => {
    if (role === member.role || !canManage) {
      reset();
      return;
    }
    if (
      !window.confirm(
        `¿Cambiar el rol de ${member.name} a ${ROLE_LABELS[role]}?`,
      )
    ) {
      reset();
      return;
    }
    setRoleBusy(member.id);
    try {
      await submit("users", { id: member.id, role }, "PATCH");
    } catch {
    } finally {
      setRoleBusy("");
    }
  };
  return (
    <>
      <PageTitle
        tag="EQUIPO Y ACCESOS"
        title="Usuarios"
        description="Administra quién puede entrar al panel y qué puede hacer."
        action={
          <button
            className="admin-primary"
            disabled={!data.canManageUsers}
            onClick={openForm}
          >
            <UserPlus size={17} /> Agregar usuario
          </button>
        }
      />
      {!data.canManageUsers && (
        <div className="admin-config-note">
          <ShieldCheck size={18} />
          <div>
            <strong>Falta configurar la gestión de usuarios</strong>
            <p>
              Agrega la variable <code>SUPABASE_SERVICE_ROLE_KEY</code> en el
              servidor (archivo <code>.env.local</code> y Vercel) para crear o
              quitar cuentas desde aquí. Cambiar roles entre administradores y
              vendedores sigue disponible.
            </p>
          </div>
        </div>
      )}
      <div className="admin-panel table-panel">
        <div className="admin-panel-head">
          <div>
            <h2>Usuarios con acceso</h2>
            <p>
              {data.admins.length}{" "}
              {data.admins.length === 1
                ? "cuenta autorizada"
                : "cuentas autorizadas"}
            </p>
          </div>
        </div>
        {data.admins.map((member) => {
          const isCurrent =
            member.email.toLowerCase() === data.admin.email.toLowerCase();
          return (
            <div className="admin-product-row" key={member.id}>
              <div className="admin-product-thumb">
                <Users size={22} />
              </div>
              <div className="admin-row-main">
                <strong>
                  {member.name}
                  {isCurrent ? " (tú)" : ""}
                </strong>
                <small>{member.email}</small>
              </div>
              <select
                className="admin-role-select"
                aria-label={`Rol de ${member.name}`}
                value={member.role}
                disabled={isCurrent || !canManage || roleBusy === member.id}
                title={
                  isCurrent ? "No puedes cambiar tu propio rol." : "Cambiar rol"
                }
                onChange={(event) => {
                  const select = event.currentTarget;
                  void changeRole(member, select.value as AdminRole, () => {
                    select.value = member.role;
                  });
                }}
              >
                {ADMIN_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              {!isCurrent && data.canManageUsers && (
                <div className="admin-row-actions">
                  <button
                    title="Quitar acceso"
                    onClick={() => void remove(member)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
        <p className="form-help users-help">
          Los administradores gestionan el catálogo, el inventario, las ventas,
          los reportes, la configuración y los usuarios. Los vendedores pueden
          registrar ventas, cobrar cuotas y consultar el inventario. Cada cuenta
          puede cambiar su propia contraseña desde Configuración.
        </p>
      </div>
      {modal && (
        <Modal
          title="Agregar usuario"
          onClose={() => {
            if (!busy) setModal(false);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await submit("users", form);
                setModal(false);
                setForm(emptyForm);
              } catch (ex) {
                setError((ex as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="admin-form-grid">
              <Field label="Nombre">
                <input
                  required
                  autoFocus
                  minLength={2}
                  maxLength={60}
                  autoComplete="off"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label="Correo electrónico">
                <input
                  required
                  type="email"
                  maxLength={254}
                  autoComplete="off"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field label="Rol">
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm({ ...form, role: e.target.value as AdminRole })
                  }
                >
                  {ADMIN_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Contraseña inicial (12+ caracteres, mayúscula, minúscula, número y símbolo)">
                <div className="password-field">
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </Field>
            </div>
            <p className="form-help">{ROLE_DESCRIPTIONS[form.role]}</p>
            <p className="form-help">
              Comparte estas credenciales con la persona. Podrá cambiar su
              contraseña desde Configuración.
            </p>
            {error && <p className="form-error">{error}</p>}
            <Actions
              cancel={() => {
                if (!busy) setModal(false);
              }}
              busy={busy}
              label="Crear usuario"
            />
          </form>
        </Modal>
      )}
    </>
  );
}
