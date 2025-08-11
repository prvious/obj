interface Props {
    errors: string | string[] | undefined;
}

export default function FormErrors({ errors }: Props) {
    if (!errors) {
        return null;
    }

    const errorArray = Array.isArray(errors) ? errors : [errors];

    if (errorArray.length === 0) {
        return null;
    }

    return (
        <div className="flex flex-col text-xs text-destructive">
            {errorArray.map((error, index) => (
                <span key={index}>{error}</span>
            ))}
        </div>
    );
}
