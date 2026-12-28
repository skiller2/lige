
export interface PersonaObj {
    PersonalId: number,
    PersonalApellido:string,
    PersonalNombre:string,
    PersonalCUITCUILCUIT: string,
    DocumentoImagenFotoBlobNombreArchivo: string,
    PersonalFotoDocumentoId: number,
    image: string,
    NRO_EMPRESA: string,
    DNI: string,
    CategoriaPersonalDescripcion: string,
    FechaDesde: Date,
    FechaHasta: Date
    mails: string[]
    estudios: string
    Inconsistencia?: string | null
}

export interface ResponseBySearch {
    recordsArray: Array<Search>

}

interface Search {
    PersonalId: number,
    fullName: string
}