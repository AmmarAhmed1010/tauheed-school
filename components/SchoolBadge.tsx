export function Badge({ text }: { text: string }) {
  const c =
    /unpaid|pending|late|leave|draft|partial|part paid|short|no copies/i.test(
      text,
    )
      ? "amber"
      : /declined|absent|inactive|overdue/i.test(text)
        ? "red"
        : /active|available|paid|approved|present|published|returned|saved/i.test(
              text,
            )
          ? "green"
          : "blue";
  return (
    <span className={`status ${c}`}>
      <i />
      {text}
    </span>
  );
}
