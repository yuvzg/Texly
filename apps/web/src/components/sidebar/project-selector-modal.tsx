'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Check,
  Plus,
  Loader2,
  X,
  FileCode,
  FolderKanban,
  Clock,
  Sparkles,
} from 'lucide-react';
import type { ProjectDTO } from '@texly/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ProjectSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: ProjectDTO[];
  currentProjectId: string;
  onSelectProject: (projectId: string) => void;
  onOpenNewProjectModal?: (() => void) | undefined;
  isLoading?: boolean | undefined;
  errorMessage?: string | null | undefined;
}

export function ProjectSelectorModal({
  isOpen,
  onClose,
  projects,
  currentProjectId,
  onSelectProject,
  onOpenNewProjectModal,
  isLoading = false,
  errorMessage = null,
}: ProjectSelectorModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  // Remember trigger element to restore focus on close
  useEffect(() => {
    if (isOpen) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      setTimeout(() => inputRef.current?.focus(), 50);
    } else if (triggerRef.current) {
      triggerRef.current.focus();
    }
  }, [isOpen]);

  // Filter projects by search query
  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return projects;
    const q = searchQuery.toLowerCase();
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.engine.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q)),
    );
  }, [projects, searchQuery]);

  // Reset selected index when search changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  // Keyboard navigation inside modal
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev < filteredProjects.length - 1 ? prev + 1 : prev));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : 0));
      } else if (e.key === 'Enter') {
        const target = filteredProjects[selectedIndex];
        if (target) {
          e.preventDefault();
          onSelectProject(target.id);
          onClose();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredProjects, selectedIndex, onClose, onSelectProject]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/60 backdrop-blur-sm animate-in fade-in select-none"
      onClick={onClose}
      data-testid="project-selector-modal"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-selector-title"
        className="w-full max-w-lg bg-[#111114] border border-[#27272A] rounded-xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Search Input */}
        <div className="p-3 border-b border-[#27272A]/50 flex items-center gap-2.5 bg-[#18181C]">
          <Search className="h-4 w-4 text-[#60A5FA] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name or engine... (Mod-K)"
            aria-label="Search projects"
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            data-testid="project-search-input"
          />
          <button
            type="button"
            onClick={onClose}
            className="h-6 w-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#172554]/40 transition-colors cursor-pointer"
            aria-label="Close project selector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Title hidden visually for screen readers */}
        <h2 id="project-selector-title" className="sr-only">
          Select or Switch Project
        </h2>

        {/* Projects List */}
        <div
          className="max-h-80 overflow-y-auto p-2 space-y-1 text-xs scrollbar-thin"
          data-testid="project-list-container"
        >
          {isLoading ? (
            <div className="py-8 text-center text-zinc-400 flex flex-col items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-[#60A5FA]" />
              <span>Loading projects...</span>
            </div>
          ) : errorMessage ? (
            <div className="py-6 px-4 text-center text-red-400">
              <p className="font-medium">Failed to load projects</p>
              <p className="text-[11px] text-zinc-400 mt-1">{errorMessage}</p>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="py-8 text-center text-zinc-400">
              <FolderKanban className="h-8 w-8 text-zinc-600 mx-auto mb-2 opacity-50" />
              <p className="font-medium text-zinc-300">No projects found</p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {searchQuery
                  ? 'Try a different search term'
                  : 'Create a new project to get started'}
              </p>
            </div>
          ) : (
            filteredProjects.map((project, idx) => {
              const isSelected = project.id === currentProjectId;
              const isHighlighted = idx === selectedIndex;

              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    onSelectProject(project.id);
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn(
                    'w-full px-3 py-2.5 rounded-lg flex items-center justify-between transition-colors text-left cursor-pointer group',
                    isHighlighted
                      ? 'bg-[#172554]/50 text-white'
                      : 'text-zinc-300 hover:bg-[#172554]/30',
                  )}
                  data-testid={`project-item-${project.id}`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <div className="h-7 w-7 rounded-md bg-[#172554]/60 border border-[#27272A] flex items-center justify-center shrink-0">
                      <FileCode className="h-3.5 w-3.5 text-[#60A5FA]" />
                    </div>
                    <div className="truncate">
                      <div className="font-medium text-zinc-100 truncate group-hover:text-[#60A5FA] transition-colors">
                        {project.name}
                      </div>
                      <div className="text-[10px] text-zinc-500 flex items-center gap-2 mt-0.5 font-mono">
                        <span>{project.engine}</span>
                        {project.updatedAt && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-2.5 w-2.5" />
                            {new Date(project.updatedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isSelected && (
                    <span
                      className="flex items-center gap-1 text-[11px] font-medium text-[#60A5FA] bg-[#2563EB]/15 px-2 py-0.5 rounded-full border border-[#27272A] shrink-0"
                      title="Current Project"
                    >
                      <Check className="h-3 w-3" />
                      <span>Current</span>
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer with Actions and Keyboard Hints */}
        <div className="p-2.5 border-t border-[#27272A]/50 bg-[#0A0A0C] flex items-center justify-between text-[11px] text-zinc-400">
          <div className="flex items-center gap-3">
            {onOpenNewProjectModal && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  onClose();
                  onOpenNewProjectModal();
                }}
                className="h-7 text-xs border-[#27272A] text-[#60A5FA] hover:bg-[#172554]/40 flex items-center gap-1.5 cursor-pointer"
                data-testid="modal-new-project-button"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Project</span>
              </Button>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-3 font-mono text-[10px] text-zinc-500">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
        </div>
      </div>
    </div>
  );
}
