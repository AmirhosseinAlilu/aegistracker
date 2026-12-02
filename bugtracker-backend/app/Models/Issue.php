<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Issue extends Model
{
    use HasFactory;

    protected $fillable = [
        'code',
        'title',
        'description',
        'affected_service',
        'technical_root_cause',
        'category',
        'severity',
        'status',
        'reporter_id',
        'assignee_id',
        'sla_deadline_at',
        'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'status' => IssueStatus::class,
            'severity' => IssueSeverity::class,
            'category' => IssueCategory::class,
            'sla_deadline_at' => 'datetime',
            'resolved_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reporter_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }
}
