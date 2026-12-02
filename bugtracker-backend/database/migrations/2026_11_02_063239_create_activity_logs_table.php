<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('activity_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor_role_label')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('action_type'); // created, status_updated, permission_toggled, deleted, exported
            $table->string('subject_type')->nullable();
            $table->string('subject_code')->nullable();
            $table->text('description_fa');
            $table->json('diff_json')->nullable();
            $table->timestamps();

            $table->index('action_type');
            $table->index('actor_id');
            $table->index('subject_code');
            $table->index('created_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
    }
};
