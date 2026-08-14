// Fallback só. Middleware sempre reescreve "/" pra variant-a ou variant-b
// antes de chegar aqui. Só aparece se middleware falhar/for desativado.
export default function Page() {
  return <p>A/B test app — middleware deveria ter reescrito essa rota.</p>;
}
