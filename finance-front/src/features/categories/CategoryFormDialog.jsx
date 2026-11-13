import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { ColorPicker, IconPicker } from "@/components/ui/Pickers";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { handleFormError } from "@/lib/form-errors";

const schema = z.object({
  name: z.string().trim().min(1, "Informe o nome.").max(60, "Use no máximo 60 caracteres."),
  color: z.string(),
  icon: z.string(),
});

/**
 * Create a category (or subcategory when `parent` is given) or edit one.
 * Kind and parent are fixed after creation.
 */
export function CategoryFormDialog({ open, onClose, kind, parent, category, onSaved }) {
  const toast = useToast();
  const editing = Boolean(category);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { name: "", color: "#578cff", icon: "tag" } });

  useEffect(() => {
    if (!open) return;
    reset(
      category
        ? { name: category.name, color: category.color, icon: category.icon }
        : { name: "", color: parent?.color ?? "#578cff", icon: parent?.icon ?? "tag" },
    );
  }, [open, category, parent, reset]);

  const color = useWatch({ control, name: "color" });

  async function onSubmit(values) {
    try {
      if (editing) {
        await api(`/categories/${category.id}`, { method: "PATCH", body: values });
      } else {
        await api("/categories", { method: "POST", body: { ...values, kind, parentId: parent?.id ?? null } });
      }
      toast.success(editing ? "Categoria atualizada." : "Categoria criada.");
      onSaved();
      onClose();
    } catch (error) {
      handleFormError(error, setError, toast);
    }
  }

  const title = editing ? "Editar categoria" : parent ? `Nova subcategoria de ${parent.name}` : kind === "INCOME" ? "Nova categoria de receita" : "Nova categoria de despesa";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="category-form" loading={isSubmitting}>
            {editing ? "Salvar" : "Criar"}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <Field label="Nome" error={errors.name?.message}>
          {(a11y) => <Input {...a11y} autoFocus {...register("name")} />}
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-[560]">Cor</span>
          <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-[560]">Ícone</span>
          <Controller
            control={control}
            name="icon"
            render={({ field }) => <IconPicker value={field.value} onChange={field.onChange} color={color} />}
          />
        </div>
      </form>
    </Dialog>
  );
}
