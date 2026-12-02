<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\RoleSlug;
use App\Models\User;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreIssueRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->can('create', \App\Models\Issue::class) ?? false;
    }

    /**
     * Sanitize input before validation to neutralize XSS vectors.
     */
    protected function prepareForValidation(): void
    {
        $sanitized = [];

        foreach (['title', 'description', 'affected_service', 'technical_root_cause'] as $field) {
            if ($this->has($field) && $this->input($field) !== null) {
                $sanitized[$field] = $this->sanitizeText((string) $this->input($field));
            }
        }

        if (! empty($sanitized)) {
            $this->merge($sanitized);
        }
    }

    protected function sanitizeText(string $input): string
    {
        $clean = str_replace("\0", '', $input);
        $clean = (string) preg_replace('/<(script|style)\b[^>]*>.*?<\/\1>/is', '', $clean);
        $clean = strip_tags($clean);

        return trim($clean);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:10000'],
            'affected_service' => ['sometimes', 'nullable', 'string', 'max:120'],
            'technical_root_cause' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'category' => ['required', Rule::enum(IssueCategory::class)],
            'severity' => ['required', Rule::enum(IssueSeverity::class)],
            'assignee_id' => [
                'nullable',
                'integer',
                'exists:users,id',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if ($value === null) {
                        return;
                    }

                    $assignee = User::with('role')->find((int) $value);
                    if ($assignee && $assignee->role?->slug === RoleSlug::REPORTER->value) {
                        $fail('Issues cannot be assigned to users with the Reporter role.');
                    }
                },
            ],
        ];
    }

    /**
     * Custom validation messages.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'title.required' => 'Issue title is required.',
            'title.max' => 'Issue title must not exceed 255 characters.',
            'description.required' => 'Issue description is required.',
            'description.max' => 'Issue description must not exceed 10,000 characters.',
            'category.required' => 'Issue category is required.',
            'category.Illuminate\Validation\Rules\Enum' => 'Selected category is invalid.',
            'severity.required' => 'Issue severity is required.',
            'severity.Illuminate\Validation\Rules\Enum' => 'Selected severity is invalid.',
            'assignee_id.exists' => 'Selected assignee does not exist.',
        ];
    }
}
