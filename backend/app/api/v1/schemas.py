import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class AuthInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class RegisterInput(AuthInput):
    name: str = Field(min_length=2, max_length=120)


class UserView(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    role: str


class AuthResult(BaseModel):
    token: str
    user: UserView


class ForgotPasswordInput(BaseModel):
    email: EmailStr


class ResetPasswordInput(BaseModel):
    token: str = Field(min_length=32, max_length=256)
    password: str = Field(min_length=8, max_length=128)


class ChangePasswordInput(BaseModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class SessionView(BaseModel):
    id: uuid.UUID
    created_at: datetime
    expires_at: datetime
    current: bool = False


class CategoryView(BaseModel):
    id: uuid.UUID
    slug: str
    name: str

    model_config = ConfigDict(from_attributes=True)


class ProductInput(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    slug: str = Field(min_length=2, max_length=160, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: str = Field(min_length=5, max_length=5000)
    category: str = Field(min_length=2, max_length=120)
    price: int = Field(ge=0)
    stock: int = Field(ge=0, default=0)
    status: str = Field(pattern=r"^(draft|published|archived)$", default="draft")
    image_url: str = Field(min_length=1, max_length=2000)
    image_alt: str = Field(default="Product image", max_length=240)


class ProductView(BaseModel):
    id: uuid.UUID
    slug: str
    title: str
    description: str
    category: str
    price: int
    stock: int
    status: str
    image_url: str
    image_alt: str


class MessageInput(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    product_id: uuid.UUID | None = None


class MessageView(BaseModel):
    id: uuid.UUID
    sender: str
    body: str
    timestamp: datetime
    product_id: uuid.UUID | None


class ConversationView(BaseModel):
    id: uuid.UUID
    customer_name: str
    customer_email: str
    status: str
    last_message: str
    last_message_at: datetime
    messages: list[MessageView] = []


class ConversationStatusInput(BaseModel):
    status: Literal["open", "resolved", "archived"]


class BusinessSettingsInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    support_email: EmailStr
    primary_color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    logo_url: str | None = Field(default=None, max_length=2000)
    logo_public_id: str | None = Field(default=None, max_length=255)
    brand_mark_url: str | None = Field(default=None, max_length=2000)
    brand_mark_public_id: str | None = Field(default=None, max_length=255)
    favicon_url: str | None = Field(default=None, max_length=2000)
    favicon_public_id: str | None = Field(default=None, max_length=255)


class BusinessSettingsView(BusinessSettingsInput):
    updated_at: datetime


class BrandAssetView(BaseModel):
    kind: Literal["logo", "brand_mark", "favicon"]
    url: str
    public_id: str
    width: int | None = None
    height: int | None = None
    format: str | None = None


class MediaAssetView(BaseModel):
    url: str
    public_id: str
    width: int | None = None
    height: int | None = None
    format: str | None = None
