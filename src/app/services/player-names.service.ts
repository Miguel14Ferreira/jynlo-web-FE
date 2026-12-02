import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';

export interface TableName { playerId: number; name: string; canRename: boolean; linkId: number | null; }
export interface PlayerNameSettings { playersCanRename: boolean; canManage: boolean; mine: TableName[]; }
export interface PlayerNameChange { id: number; playerId: number; oldName: string; newName: string; changedBy: string; byAdmin: boolean; changedAt: string; }

/** Names in a community table: the player's own (after linking) and, for admins, all of them. */
@Injectable({ providedIn: 'root' })
export class PlayerNamesService {
  constructor(private readonly http: HttpClient) {}
  private base(id: number): string { return environment.apiUrl + '/api/communities/' + id + '/player-names'; }
  settings(id: number): Observable<PlayerNameSettings> { return this.http.get<PlayerNameSettings>(this.base(id)); }
  update(id: number, playersCanRename: boolean): Observable<PlayerNameSettings> {
    return this.http.put<PlayerNameSettings>(this.base(id), { playersCanRename });
  }
  rename(id: number, playerId: number, name: string): Observable<TableName> {
    return this.http.put<TableName>(this.base(id) + '/' + playerId, { name });
  }
  /** "O meu nome nesta comunidade": sets (or renames) the caller's own name in this community. */
  setMine(id: number, name: string): Observable<TableName> {
    return this.http.put<TableName>(this.base(id) + '/mine', { name });
  }
  all(id: number): Observable<TableName[]> { return this.http.get<TableName[]>(this.base(id) + '/all'); }
  changes(id: number): Observable<PlayerNameChange[]> { return this.http.get<PlayerNameChange[]>(this.base(id) + '/changes'); }
  unlink(id: number, linkId: number): Observable<void> {
    return this.http.delete<void>(environment.apiUrl + '/api/communities/' + id + '/competition/historical-player-links/my-claims/' + linkId);
  }
}
